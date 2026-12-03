// Plant care reminders: a two-thread console app.
//
//   user thread      reads commands: add plants, add tasks, mark tasks done, list
//   reminder thread  sleeps until the next task is due, then prints a reminder
//
// Build: g++ -std=c++17 -O2 -Wall -Wextra -pthread plant_reminders.cpp -o plant_reminders
#include <algorithm>
#include <cctype>
#include <chrono>
#include <condition_variable>
#include <ctime>
#include <functional>
#include <iomanip>
#include <iostream>
#include <mutex>
#include <optional>
#include <regex>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

using Clock = std::chrono::system_clock;
using TimePoint = Clock::time_point;

struct Plant {
  int id;
  std::string name;
};

struct Task {
  int id;
  int plantId;
  std::string description;
  TimePoint due;
  bool done = false;
  bool reminded = false;
};

// A copy of a task joined with its plant's name. Safe to use after the lock is released.
struct TaskView {
  int id;
  std::string plant;
  std::string description;
  TimePoint due;
  bool done;
  bool reminded;
};

enum class MarkResult { Done, AlreadyDone, NotFound };

// ---------------------------------------------------------------- helpers

std::string trim(const std::string& s) {
  const auto notSpace = [](unsigned char c) { return !std::isspace(c); };
  const auto first = std::find_if(s.begin(), s.end(), notSpace);
  const auto last = std::find_if(s.rbegin(), s.rend(), notSpace).base();
  return first < last ? std::string(first, last) : std::string();
}

std::string toLower(std::string s) {
  std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
  return s;
}

// std::localtime is not thread-safe, so use the re-entrant variants.
std::tm toLocal(std::time_t t) {
  std::tm tm{};
#ifdef _WIN32
  localtime_s(&tm, &t);
#else
  localtime_r(&t, &tm);
#endif
  return tm;
}

std::string formatTime(TimePoint tp) {
  const std::tm tm = toLocal(Clock::to_time_t(tp));
  std::ostringstream out;
  out << std::put_time(&tm, "%b %d %H:%M:%S");
  return out.str();
}

// Accepts "30s", "15m", "2h", "1d" (from now) or "HH:MM" (next time the clock shows that).
std::optional<TimePoint> parseDue(const std::string& text) {
  static const std::regex relative(R"(^(\d{1,6})\s*([smhd])$)", std::regex::icase);
  static const std::regex clockTime(R"(^(\d{1,2}):(\d{2})$)");
  const TimePoint now = Clock::now();
  std::smatch m;

  if (std::regex_match(text, m, relative)) {
    const long long n = std::stoll(m[1]);
    switch (std::tolower(static_cast<unsigned char>(m[2].str()[0]))) {
      case 's': return now + std::chrono::seconds(n);
      case 'm': return now + std::chrono::minutes(n);
      case 'h': return now + std::chrono::hours(n);
      case 'd': return now + std::chrono::hours(24 * n);
    }
  }

  if (std::regex_match(text, m, clockTime)) {
    const int hour = std::stoi(m[1]);
    const int minute = std::stoi(m[2]);
    if (hour > 23 || minute > 59) return std::nullopt;
    std::tm tm = toLocal(Clock::to_time_t(now));
    tm.tm_hour = hour;
    tm.tm_min = minute;
    tm.tm_sec = 0;
    tm.tm_isdst = -1;
    std::time_t t = std::mktime(&tm);
    if (t == static_cast<std::time_t>(-1)) return std::nullopt;
    if (Clock::from_time_t(t) <= now) {  // already passed today, so use tomorrow
      tm.tm_mday += 1;
      tm.tm_isdst = -1;
      t = std::mktime(&tm);
      if (t == static_cast<std::time_t>(-1)) return std::nullopt;
    }
    return Clock::from_time_t(t);
  }
  return std::nullopt;
}

std::optional<int> parseInt(const std::string& text) {
  if (text.empty() || text.size() > 9 || !std::all_of(text.begin(), text.end(), [](unsigned char c) { return std::isdigit(c); })) {
    return std::nullopt;
  }
  return std::stoi(text);
}

// ---------------------------------------------------------------- shared state

// Both threads print through this, so a reminder never lands in the middle of a line.
class Console {
 public:
  void print(const std::string& text) {
    std::lock_guard<std::mutex> lock(m_);
    std::cout << text << std::flush;
  }

 private:
  std::mutex m_;
};

// All plants and tasks. Every public method locks the mutex, so any thread can call any of them.
class Garden {
 public:
  // Returns nullopt if a plant with this name already exists.
  std::optional<int> addPlant(const std::string& name) {
    std::lock_guard<std::mutex> lock(m_);
    const std::string key = toLower(name);
    for (const auto& p : plants_) {
      if (toLower(p.name) == key) return std::nullopt;
    }
    plants_.push_back({nextPlantId_++, name});
    return plants_.back().id;
  }

  // Returns nullopt if the plant does not exist. Wakes the reminder thread, because the
  // new task may be due sooner than whatever it is currently waiting for.
  std::optional<int> addTask(int plantId, const std::string& description, TimePoint due) {
    int id;
    {
      std::lock_guard<std::mutex> lock(m_);
      if (!plantNameLocked(plantId)) return std::nullopt;
      id = nextTaskId_++;
      tasks_.push_back({id, plantId, description, due});
    }
    cv_.notify_all();
    return id;
  }

  MarkResult markDone(int taskId) {
    MarkResult result = MarkResult::NotFound;
    {
      std::lock_guard<std::mutex> lock(m_);
      for (auto& t : tasks_) {
        if (t.id != taskId) continue;
        result = t.done ? MarkResult::AlreadyDone : MarkResult::Done;
        t.done = true;
        break;
      }
    }
    cv_.notify_all();  // the task the reminder thread was waiting for may be gone
    return result;
  }

  std::vector<Plant> plants() const {
    std::lock_guard<std::mutex> lock(m_);
    return plants_;
  }

  std::vector<TaskView> tasks() const {
    std::lock_guard<std::mutex> lock(m_);
    std::vector<TaskView> out;
    for (const auto& t : tasks_) {
      out.push_back({t.id, *plantNameLocked(t.plantId), t.description, t.due, t.done, t.reminded});
    }
    std::sort(out.begin(), out.end(), [](const TaskView& a, const TaskView& b) { return a.due < b.due; });
    return out;
  }

  void stop() {
    {
      std::lock_guard<std::mutex> lock(m_);
      stopping_ = true;
    }
    cv_.notify_all();
  }

  // Body of the reminder thread. Sleeps until the earliest pending task is due. The wait is
  // cut short whenever a task is added, finished, or the program is stopping, and then the
  // earliest task is looked up again. There is no polling and no lost wake-up, because the
  // checks and the wait both happen under the same mutex.
  void reminderLoop(Console& console) {
    std::unique_lock<std::mutex> lock(m_);
    while (!stopping_) {
      Task* next = earliestPendingLocked();
      if (!next) {
        cv_.wait(lock);
        continue;
      }
      if (next->due > Clock::now()) {
        cv_.wait_until(lock, next->due);
        continue;
      }
      next->reminded = true;
      const std::string message = "\a\n*** REMINDER: " + next->description + "  [" + *plantNameLocked(next->plantId) +
                                  ", due " + formatTime(next->due) + "]\n> ";
      lock.unlock();  // never print while holding the data lock
      console.print(message);
      lock.lock();
    }
  }

 private:
  Task* earliestPendingLocked() {
    Task* best = nullptr;
    for (auto& t : tasks_) {
      if (!t.done && !t.reminded && (!best || t.due < best->due)) best = &t;
    }
    return best;
  }

  const std::string* plantNameLocked(int plantId) const {
    for (const auto& p : plants_) {
      if (p.id == plantId) return &p.name;
    }
    return nullptr;
  }

  mutable std::mutex m_;
  std::condition_variable cv_;
  std::vector<Plant> plants_;
  std::vector<Task> tasks_;
  int nextPlantId_ = 1;
  int nextTaskId_ = 1;
  bool stopping_ = false;
};

// ---------------------------------------------------------------- user thread

namespace {

const char* kMenu =
    "\nPlant care reminders\n"
    "  1) add plant\n"
    "  2) add task\n"
    "  3) mark task done\n"
    "  4) list tasks\n"
    "  5) quit\n";

// Prints a prompt and reads one line. Returns nullopt when input has ended (Ctrl-D).
std::optional<std::string> ask(Console& console, const std::string& prompt) {
  console.print(prompt);
  std::string line;
  if (!std::getline(std::cin, line)) return std::nullopt;
  return trim(line);
}

// Each action returns false when input has ended, so the caller can shut down.
bool addPlant(Garden& garden, Console& console) {
  const auto name = ask(console, "Plant name: ");
  if (!name) return false;
  if (name->empty()) {
    console.print("Name can't be empty.\n");
  } else if (const auto id = garden.addPlant(*name)) {
    console.print("Added plant #" + std::to_string(*id) + ": " + *name + "\n");
  } else {
    console.print("You already have a plant called \"" + *name + "\".\n");
  }
  return true;
}

bool addTask(Garden& garden, Console& console) {
  const auto plants = garden.plants();
  if (plants.empty()) {
    console.print("Add a plant first (option 1).\n");
    return true;
  }
  std::string listing = "Plants:\n";
  for (const auto& p : plants) listing += "  " + std::to_string(p.id) + ") " + p.name + "\n";
  console.print(listing);

  const auto plantText = ask(console, "Plant number: ");
  if (!plantText) return false;
  const auto plantId = parseInt(*plantText);
  if (!plantId) {
    console.print("Please enter a plant number from the list.\n");
    return true;
  }

  const auto description = ask(console, "Task (for example \"Water\"): ");
  if (!description) return false;
  if (description->empty()) {
    console.print("The task can't be empty.\n");
    return true;
  }

  const auto dueText = ask(console, "Due in (30s, 15m, 2h, 1d) or at a time (18:30): ");
  if (!dueText) return false;
  const auto due = parseDue(*dueText);
  if (!due) {
    console.print("I couldn't read that time. Try 30s, 15m, 2h, 1d or 18:30.\n");
    return true;
  }

  if (const auto id = garden.addTask(*plantId, *description, *due)) {
    console.print("Added task #" + std::to_string(*id) + ", due " + formatTime(*due) + "\n");
  } else {
    console.print("There is no plant number " + std::to_string(*plantId) + ".\n");
  }
  return true;
}

bool markDone(Garden& garden, Console& console) {
  std::string listing = "Open tasks:\n";
  bool any = false;
  for (const auto& t : garden.tasks()) {
    if (t.done) continue;
    any = true;
    listing += "  " + std::to_string(t.id) + ") " + t.plant + ": " + t.description + "\n";
  }
  if (!any) {
    console.print("Nothing to mark done.\n");
    return true;
  }
  console.print(listing);

  const auto idText = ask(console, "Task number: ");
  if (!idText) return false;
  const auto id = parseInt(*idText);
  if (!id) {
    console.print("Please enter a task number from the list.\n");
    return true;
  }
  switch (garden.markDone(*id)) {
    case MarkResult::Done: console.print("Marked task #" + std::to_string(*id) + " as done.\n"); break;
    case MarkResult::AlreadyDone: console.print("Task #" + std::to_string(*id) + " was already done.\n"); break;
    case MarkResult::NotFound: console.print("There is no task number " + std::to_string(*id) + ".\n"); break;
  }
  return true;
}

void listTasks(Garden& garden, Console& console) {
  const auto tasks = garden.tasks();
  if (tasks.empty()) {
    console.print("No tasks yet.\n");
    return;
  }
  std::string out = "Tasks:\n";
  for (const auto& t : tasks) {
    const char* mark = t.done ? "[x]" : (t.reminded ? "[!]" : "[ ]");
    out += "  #" + std::to_string(t.id) + " " + mark + " " + t.plant + ": " + t.description + " - due " + formatTime(t.due);
    if (!t.done && t.reminded) out += " (reminder sent)";
    out += "\n";
  }
  console.print(out);
}

}  // namespace

void userLoop(Garden& garden, Console& console) {
  console.print(kMenu);
  for (;;) {
    const auto line = ask(console, "> ");
    if (!line) break;  // input closed
    const std::string cmd = toLower(*line);
    bool keepGoing = true;
    if (cmd == "1" || cmd == "plant") keepGoing = addPlant(garden, console);
    else if (cmd == "2" || cmd == "task") keepGoing = addTask(garden, console);
    else if (cmd == "3" || cmd == "done") keepGoing = markDone(garden, console);
    else if (cmd == "4" || cmd == "list") listTasks(garden, console);
    else if (cmd == "5" || cmd == "quit" || cmd == "q") break;
    else if (cmd == "?" || cmd == "help") console.print(kMenu);
    else if (!cmd.empty()) console.print("Unknown command. Type ? for the menu.\n");
    if (!keepGoing) break;
  }
  garden.stop();  // tells the reminder thread to finish
}

int main() {
  Garden garden;
  Console console;

  std::thread reminder(&Garden::reminderLoop, &garden, std::ref(console));
  std::thread user(userLoop, std::ref(garden), std::ref(console));

  user.join();
  reminder.join();
  std::cout << "\nGoodbye!\n";
  return 0;
}

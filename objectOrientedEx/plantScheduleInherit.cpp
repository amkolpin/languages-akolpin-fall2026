// Houseplant Maintenance Schedule (object-oriented, C++17)
// Build: g++ -std=c++17 -Wall -o plantSchedule plantSchedule.cpp
// Run:   ./plantSchedule
//
// Class hierarchy (note Orchid has TWO parents: multiple inheritance):
//
//                      Plant
//          ┌─────────────┼───────────────┐
//      Succulent   TropicalPlant     FloweringPlant     <- both of these inherit
//                      │      \         /                  Plant *virtually*
//                    Fern      \       /
//                               Orchid

#include <algorithm>
#include <ctime>
#include <iomanip>
#include <iostream>
#include <map>
#include <memory>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

// ---- Simple date helpers: a date is just a count of days since 1970-01-01 ----
using Day = long;

Day daysFromCivil(int y, unsigned m, unsigned d) {  // Howard Hinnant's algorithm
    y -= m <= 2;
    const long era = (y >= 0 ? y : y - 399) / 400;
    const unsigned yoe = static_cast<unsigned>(y - era * 400);
    const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
    const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return era * 146097 + static_cast<long>(doe) - 719468;
}

Day today() {
    std::time_t t = std::time(nullptr);
    std::tm lt = *std::localtime(&t);
    return daysFromCivil(lt.tm_year + 1900, lt.tm_mon + 1, lt.tm_mday);
}

std::string formatDay(Day day) {
    std::time_t t = static_cast<std::time_t>(day) * 86400;
    std::tm tm = *std::gmtime(&t);
    char buf[32];
    std::strftime(buf, sizeof(buf), "%a, %b %d", &tm);
    return buf;
}

// ---- A single recurring care task (e.g. "water every 7 days") ----
class CareTask {
public:
    CareTask(std::string name, int intervalDays, Day lastDone)
        : name_(std::move(name)), intervalDays_(intervalDays), lastDone_(lastDone) {}

    const std::string& name() const { return name_; }
    Day nextDue() const { return lastDone_ + intervalDays_; }
    bool isDue(Day now) const { return now >= nextDue(); }
    long daysUntilDue(Day now) const { return nextDue() - now; }
    void complete(Day when) { lastDone_ = when; }
    void setLastDone(Day when) { lastDone_ = when; }

private:
    std::string name_;
    int intervalDays_;
    Day lastDone_;
};

// ---- A plant owns a set of care tasks ----
class Plant {
public:
    Plant(std::string name, std::string species, std::string location)
        : name_(std::move(name)), species_(std::move(species)), location_(std::move(location)) {}
    virtual ~Plant() = default;

    const std::string& name() const { return name_; }
    const std::string& species() const { return species_; }
    const std::string& location() const { return location_; }
    std::map<std::string, CareTask>& tasks() { return tasks_; }
    const std::map<std::string, CareTask>& tasks() const { return tasks_; }

    // Adds (or replaces) a task. Returns *this so calls can be chained.
    Plant& addTask(const std::string& name, int intervalDays, Day lastDone = today()) {
        tasks_.insert_or_assign(name, CareTask(name, intervalDays, lastDone));
        return *this;
    }

    Plant& removeTask(const std::string& name) {
        tasks_.erase(name);
        return *this;
    }

    void completeTask(const std::string& name, Day when = today()) {
        auto it = tasks_.find(name);
        if (it == tasks_.end()) throw std::runtime_error(name_ + " has no task \"" + name + "\"");
        it->second.complete(when);
    }

    std::vector<const CareTask*> dueTasks(Day now = today()) const {
        std::vector<const CareTask*> due;
        for (const auto& [taskName, task] : tasks_)
            if (task.isDue(now)) due.push_back(&task);
        return due;
    }

private:
    std::string name_, species_, location_;
    std::map<std::string, CareTask> tasks_;
};

// ---- Succulents: plain single inheritance ----
class Succulent : public Plant {
public:
    Succulent(std::string name, std::string species, std::string location)
        : Plant(std::move(name), std::move(species), std::move(location)) {
        addTask("water", 14).addTask("fertilize", 60).addTask("rotate", 14);
    }
};

// ---- TropicalPlant inherits Plant *virtually* ----
// "virtual" here means: if a class ends up with several paths back to Plant
// (the "diamond"), they all share ONE Plant object instead of getting one each.
class TropicalPlant : public virtual Plant {
public:
    TropicalPlant(const std::string& name, const std::string& species, const std::string& location)
        : Plant(name, species, location) {  // only used when a TropicalPlant is the most-derived class
        addTask("water", 7)
            .addTask("mist", 3)
            .addTask("fertilize", 30)
            .addTask("rotate", 14)
            .addTask("repot", 365);
    }
};

class Fern : public TropicalPlant {
public:
    // With a virtual base, the MOST-DERIVED class must construct Plant itself,
    // so Fern lists Plant(...) in its initializer list too.
    Fern(const std::string& name, const std::string& species, const std::string& location)
        : Plant(name, species, location), TropicalPlant(name, species, location) {
        addTask("water", 4);  // ferns like consistently moist soil (overrides default)
        addTask("prune dead fronds", 30);
    }
};

// ---- A second "branch": anything that blooms ----
class FloweringPlant : public virtual Plant {
public:
    FloweringPlant(const std::string& name, const std::string& species,
                   const std::string& location, std::string bloomSeason)
        : Plant(name, species, location), bloomSeason_(std::move(bloomSeason)) {
        addTask("trim spent blooms", 30).addTask("fertilize", 14);  // bloom-boosting feed
    }

    const std::string& bloomSeason() const { return bloomSeason_; }

private:
    std::string bloomSeason_;
};

// ---- MULTIPLE INHERITANCE: an Orchid is both a tropical plant and a flowering plant ----
class Orchid : public TropicalPlant, public FloweringPlant {
public:
    Orchid(const std::string& name, const std::string& location)
        // Plant is a virtual base, so Orchid (the most-derived class) builds it exactly once.
        // The Plant(...) calls inside TropicalPlant and FloweringPlant are skipped.
        : Plant(name, kSpecies, location),
          TropicalPlant(name, kSpecies, location),
          FloweringPlant(name, kSpecies, location, "Winter-Spring") {
        // Constructors ran in order: Plant -> TropicalPlant -> FloweringPlant -> Orchid.
        removeTask("mist").removeTask("repot").addTask("repot", 730);  // orchids hate being disturbed
    }

private:
    static constexpr const char* kSpecies = "Phalaenopsis orchid";
};

// ---- The schedule manages all plants and reports on what needs doing ----
class PlantSchedule {
public:
    Plant& addPlant(std::unique_ptr<Plant> plant) {
        plants_.push_back(std::move(plant));
        return *plants_.back();
    }

    void printReport(Day now = today()) const {
        std::cout << "\n🌿 Plant Care Report for " << formatDay(now) << "\n"
                  << std::string(40, '=') << "\n\nDue now:\n";

        bool anyDue = false;
        for (const auto& plant : plants_) {
            auto due = plant->dueTasks(now);
            if (due.empty()) continue;
            anyDue = true;
            std::cout << "  " << plant->name() << " (" << plant->location() << "): ";
            for (size_t i = 0; i < due.size(); ++i)
                std::cout << (i ? ", " : "") << due[i]->name();
            std::cout << "\n";
        }
        if (!anyDue) std::cout << "  Nothing! All plants are happy.\n";

        std::cout << "\nComing up this week:\n";
        struct Upcoming { const Plant* plant; const CareTask* task; long inDays; };
        std::vector<Upcoming> upcoming;
        for (const auto& plant : plants_)
            for (const auto& [taskName, task] : plant->tasks()) {
                long d = task.daysUntilDue(now);
                if (d > 0 && d <= 7) upcoming.push_back({plant.get(), &task, d});
            }
        std::sort(upcoming.begin(), upcoming.end(),
                  [](const Upcoming& a, const Upcoming& b) { return a.inDays < b.inDays; });

        if (upcoming.empty()) std::cout << "  Nothing scheduled.\n";
        for (const auto& u : upcoming)
            std::cout << "  " << formatDay(u.task->nextDue()) << " (in " << u.inDays << "d) - "
                      << u.task->name() << " " << u.plant->name() << "\n";
        std::cout << "\n";
    }

private:
    std::vector<std::unique_ptr<Plant>> plants_;
};

int main() {
    const Day now = today();
    PlantSchedule schedule;

    Plant& spike = schedule.addPlant(std::make_unique<Succulent>("Spike", "Aloe vera", "Kitchen window"));
    Plant& monty = schedule.addPlant(std::make_unique<TropicalPlant>("Monty", "Monstera deliciosa", "Living room"));
    Plant& fernando = schedule.addPlant(std::make_unique<Fern>("Fernando", "Boston fern", "Bathroom"));
    Plant& ophelia = schedule.addPlant(std::make_unique<Orchid>("Ophelia", "Bedroom"));

    // --- Multiple inheritance demo ---
    auto* orchid = dynamic_cast<Orchid*>(&ophelia);
    std::cout << "\n🌸 Multiple inheritance: Orchid is a TropicalPlant AND a FloweringPlant\n"
              << std::string(40, '=') << "\n"
              << "  is TropicalPlant? " << (dynamic_cast<TropicalPlant*>(&ophelia) != nullptr) << "\n"
              << "  is FloweringPlant? " << (dynamic_cast<FloweringPlant*>(&ophelia) != nullptr) << "\n"
              << "  is Fern? " << (dynamic_cast<Fern*>(&ophelia) != nullptr) << "\n"
              << "  bloom season (from FloweringPlant): " << orchid->bloomSeason() << "\n";

    // Because Plant is a virtual base, both parents share ONE Plant subobject.
    // (Without `virtual`, these would be two different Plants and name() would be ambiguous.)
    const Plant* viaTropical = static_cast<TropicalPlant*>(orchid);
    const Plant* viaFlowering = static_cast<FloweringPlant*>(orchid);
    std::cout << "  both parents share the same Plant object? "
              << std::boolalpha << (viaTropical == viaFlowering) << "\n";

    // Pretend some tasks were last done a while ago
    spike.tasks().at("water").setLastDone(now - 15);
    monty.tasks().at("mist").setLastDone(now - 4);
    fernando.tasks().at("water").setLastDone(now - 2);
    ophelia.tasks().at("trim spent blooms").setLastDone(now - 31);  // from FloweringPlant

    schedule.printReport(now);

    spike.completeTask("water", now);
    std::cout << "--- After watering Spike ---";
    schedule.printReport(now);
    return 0;
}

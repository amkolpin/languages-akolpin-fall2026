// Houseplant Maintenance Schedule (object-oriented)
// Run with: node plantSchedule.js

const DAY_MS = 24 * 60 * 60 * 1000;

const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);
const fmt = (date) =>
  date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

// A single recurring care task (e.g. "water every 7 days")
class CareTask {
  constructor(name, intervalDays, lastDone = new Date()) {
    this.name = name;
    this.intervalDays = intervalDays;
    this.lastDone = startOfDay(lastDone);
  }

  get nextDue() {
    return addDays(this.lastDone, this.intervalDays);
  }

  isDue(today = new Date()) {
    return startOfDay(today) >= this.nextDue;
  }

  daysUntilDue(today = new Date()) {
    return Math.round((this.nextDue - startOfDay(today)) / DAY_MS);
  }

  complete(date = new Date()) {
    this.lastDone = startOfDay(date);
  }
}

// A plant owns a set of care tasks
class Plant {
  constructor(name, species, location) {
    this.name = name;
    this.species = species;
    this.location = location;
    this.tasks = new Map();
  }

  addTask(name, intervalDays, lastDone) {
    this.tasks.set(name, new CareTask(name, intervalDays, lastDone));
    return this; // allows chaining
  }

  completeTask(name, date) {
    const task = this.tasks.get(name);
    if (!task) throw new Error(`${this.name} has no task "${name}"`);
    task.complete(date);
  }

  dueTasks(today = new Date()) {
    return [...this.tasks.values()].filter((t) => t.isDue(today));
  }
}

// Specialized plant types supply sensible default care routines
class Succulent extends Plant {
  constructor(name, species, location) {
    super(name, species, location);
    this.addTask("water", 14).addTask("fertilize", 60).addTask("rotate", 14);
  }
}

class TropicalPlant extends Plant {
  constructor(name, species, location) {
    super(name, species, location);
    this.addTask("water", 7)
      .addTask("mist", 3)
      .addTask("fertilize", 30)
      .addTask("rotate", 14)
      .addTask("repot", 365);
  }
}

class Fern extends TropicalPlant {
  constructor(name, species, location) {
    super(name, species, location);
    this.addTask("water", 4); // ferns like consistently moist soil (overrides default)
    this.addTask("prune dead fronds", 30);
  }
}

// The schedule manages all plants and reports on what needs doing
class PlantSchedule {
  constructor() {
    this.plants = [];
  }

  addPlant(plant) {
    this.plants.push(plant);
    return this;
  }

  getDueToday(today = new Date()) {
    return this.plants
      .map((plant) => ({ plant, tasks: plant.dueTasks(today) }))
      .filter((entry) => entry.tasks.length > 0);
  }

  getUpcoming(days = 7, today = new Date()) {
    const upcoming = [];
    for (const plant of this.plants) {
      for (const task of plant.tasks.values()) {
        const d = task.daysUntilDue(today);
        if (d > 0 && d <= days) upcoming.push({ plant, task, inDays: d });
      }
    }
    return upcoming.sort((a, b) => a.inDays - b.inDays);
  }

  printReport(today = new Date()) {
    console.log(`\n🌿 Plant Care Report for ${fmt(today)}\n${"=".repeat(40)}`);

    const due = this.getDueToday(today);
    console.log("\nDue now:");
    if (due.length === 0) console.log("  Nothing! All plants are happy.");
    for (const { plant, tasks } of due) {
      console.log(`  ${plant.name} (${plant.location}): ${tasks.map((t) => t.name).join(", ")}`);
    }

    console.log("\nComing up this week:");
    const upcoming = this.getUpcoming(7, today);
    if (upcoming.length === 0) console.log("  Nothing scheduled.");
    for (const { plant, task, inDays } of upcoming) {
      console.log(`  ${fmt(task.nextDue)} (in ${inDays}d) - ${task.name} ${plant.name}`);
    }
    console.log();
  }
}

// ---- Demo ----
const today = new Date();
const schedule = new PlantSchedule()
  .addPlant(new Succulent("Spike", "Aloe vera", "Kitchen window"))
  .addPlant(new TropicalPlant("Monty", "Monstera deliciosa", "Living room"))
  .addPlant(new Fern("Fernando", "Boston fern", "Bathroom"));

// Pretend some tasks were last done a while ago
schedule.plants[0].tasks.get("water").lastDone = startOfDay(addDays(today, -15));
schedule.plants[1].tasks.get("mist").lastDone = startOfDay(addDays(today, -4));
schedule.plants[2].tasks.get("water").lastDone = startOfDay(addDays(today, -2));

schedule.printReport(today);

// Complete a task, then see the updated report
schedule.plants[0].completeTask("water", today);
console.log("--- After watering Spike ---");
schedule.printReport(today);

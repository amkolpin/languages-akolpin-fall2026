// Houseplant Maintenance Schedule (object-oriented, with a plant class hierarchy)
// Run with: node plantSchedule.js
//
// Class hierarchy:
//
//   Plant
//   ├── Succulent
//   │   ├── Cactus
//   │   └── AloeVera
//   ├── TropicalPlant
//   │   ├── Fern
//   │   │   └── BostonFern
//   │   ├── Monstera
//   │   └── Orchid
//   └── HerbPlant
//       ├── Basil
//       └── Mint

const DAY_MS = 24 * 60 * 60 * 1000;

const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);
const fmt = (date) =>
  date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

// ---------------------------------------------------------------------------
// CareTask: one recurring job (e.g. "water every 7 days")
// ---------------------------------------------------------------------------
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

// ---------------------------------------------------------------------------
// Plant: the base class for every plant in the hierarchy
// Subclasses customize behavior by overriding setupTasks(), light, careTips().
// ---------------------------------------------------------------------------
class Plant {
  constructor(name, location, species = "Unknown species") {
    this.name = name;
    this.location = location;
    this.species = species;
    this.tasks = new Map();
    this.setupTasks(); // each class in the chain adds its own defaults
  }

  // Template method: base defaults that every plant gets
  setupTasks() {
    this.addTask("water", 7).addTask("rotate", 14);
  }

  get light() {
    return "bright, indirect light";
  }

  careTips() {
    return ["Check the soil before watering; overwatering is the most common mistake."];
  }

  // Walks up the prototype chain, e.g. ["BostonFern", "Fern", "TropicalPlant", "Plant"]
  get lineage() {
    const chain = [];
    let proto = Object.getPrototypeOf(this);
    while (proto && proto !== Object.prototype) {
      chain.push(proto.constructor.name);
      proto = Object.getPrototypeOf(proto);
    }
    return chain;
  }

  addTask(name, intervalDays, lastDone) {
    this.tasks.set(name, new CareTask(name, intervalDays, lastDone)); // replaces if it exists
    return this;
  }

  removeTask(name) {
    this.tasks.delete(name);
    return this;
  }

  completeTask(name, date) {
    const task = this.tasks.get(name);
    if (!task) throw new Error(`${this.name} has no task "${name}"`);
    task.complete(date);
  }

  dueTasks(today = new Date()) {
    return [...this.tasks.values()].filter((t) => t.isDue(today));
  }

  describe() {
    return `${this.name} the ${this.species} (${this.location}) - likes ${this.light}`;
  }
}

// ===========================================================================
// Succulents
// ===========================================================================
class Succulent extends Plant {
  setupTasks() {
    super.setupTasks();
    this.addTask("water", 14).addTask("fertilize", 60);
  }

  get light() {
    return "bright, direct light";
  }

  careTips() {
    return [...super.careTips(), "Use gritty, fast-draining soil and let it dry out fully."];
  }
}

class Cactus extends Succulent {
  constructor(name, location, species = "Cactus") {
    super(name, location, species);
  }

  setupTasks() {
    super.setupTasks();
    this.addTask("water", 28).removeTask("rotate").addTask("repot", 730);
  }

  careTips() {
    return [...super.careTips(), "Water far less in winter when it is dormant."];
  }
}

class AloeVera extends Succulent {
  constructor(name, location, species = "Aloe vera") {
    super(name, location, species);
  }

  setupTasks() {
    super.setupTasks();
    this.addTask("check for pups", 90);
  }

  careTips() {
    return [...super.careTips(), "Mushy, brown leaves mean too much water."];
  }
}

// ===========================================================================
// Tropical plants
// ===========================================================================
class TropicalPlant extends Plant {
  setupTasks() {
    super.setupTasks();
    this.addTask("water", 7)
      .addTask("mist", 3)
      .addTask("fertilize", 30)
      .addTask("repot", 365);
  }

  get light() {
    return "bright, filtered light";
  }

  careTips() {
    return [...super.careTips(), "Keep humidity up and avoid cold drafts."];
  }
}

class Fern extends TropicalPlant {
  setupTasks() {
    super.setupTasks();
    this.addTask("water", 4).addTask("prune dead fronds", 30);
  }

  get light() {
    return "medium, indirect light";
  }

  careTips() {
    return [...super.careTips(), "Keep the soil evenly moist, never soggy."];
  }
}

class BostonFern extends Fern {
  constructor(name, location, species = "Boston fern") {
    super(name, location, species);
  }

  setupTasks() {
    super.setupTasks();
    this.addTask("mist", 2); // thrives on extra humidity
  }

  careTips() {
    return [...super.careTips(), "Great in bathrooms thanks to the humidity."];
  }
}

class Monstera extends TropicalPlant {
  constructor(name, location, species = "Monstera deliciosa") {
    super(name, location, species);
  }

  setupTasks() {
    super.setupTasks();
    this.addTask("wipe leaves", 14).addTask("rotate", 14);
  }

  careTips() {
    return [...super.careTips(), "Give it a moss pole to climb as it grows."];
  }
}

class Orchid extends TropicalPlant {
  constructor(name, location, species = "Phalaenopsis orchid") {
    super(name, location, species);
  }

  setupTasks() {
    super.setupTasks();
    this.removeTask("mist").addTask("fertilize", 14).addTask("trim spent blooms", 30);
  }

  careTips() {
    return [...super.careTips(), "Water at the roots; avoid leaving water in the crown."];
  }
}

// ===========================================================================
// Herbs
// ===========================================================================
class HerbPlant extends Plant {
  setupTasks() {
    super.setupTasks();
    this.addTask("water", 3).addTask("harvest / pinch back", 14).addTask("fertilize", 21);
  }

  get light() {
    return "6+ hours of direct sun";
  }

  careTips() {
    return [...super.careTips(), "Regular harvesting keeps the plant bushy."];
  }
}

class Basil extends HerbPlant {
  constructor(name, location, species = "Sweet basil") {
    super(name, location, species);
  }

  setupTasks() {
    super.setupTasks();
    this.addTask("pinch off flower buds", 7);
  }

  careTips() {
    return [...super.careTips(), "Keep it warm; basil sulks below about 50°F."];
  }
}

class Mint extends HerbPlant {
  constructor(name, location, species = "Spearmint") {
    super(name, location, species);
  }

  setupTasks() {
    super.setupTasks();
    this.addTask("repot / divide roots", 180);
  }

  get light() {
    return "bright light, tolerates partial shade";
  }

  careTips() {
    return [...super.careTips(), "Spreads aggressively, so keep it in its own pot."];
  }
}

// ---------------------------------------------------------------------------
// PlantSchedule: manages all plants and reports on what needs doing
// ---------------------------------------------------------------------------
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

  printHierarchy() {
    console.log("\n🌱 Plant Hierarchy\n" + "=".repeat(40));
    for (const plant of this.plants) {
      console.log(`  ${plant.name}: ${plant.lineage.join(" → ")}`);
    }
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

// ---------------------------------------------------------------------------
// Demo
// ---------------------------------------------------------------------------
const today = new Date();
const schedule = new PlantSchedule()
  .addPlant(new Cactus("Spike", "Office desk"))
  .addPlant(new AloeVera("Alo", "Kitchen window"))
  .addPlant(new Monstera("Monty", "Living room"))
  .addPlant(new BostonFern("Fernando", "Bathroom"))
  .addPlant(new Orchid("Ophelia", "Bedroom"))
  .addPlant(new Basil("Basilio", "Sunny sill"))
  .addPlant(new Mint("Minty", "Patio door"));

schedule.printHierarchy();

// Polymorphism: same method call, different behavior depending on the class
console.log("\n🔎 Care profiles\n" + "=".repeat(40));
for (const plant of schedule.plants) {
  console.log(`\n${plant.describe()}`);
  plant.careTips().forEach((tip) => console.log(`   - ${tip}`));
}

// instanceof works up the whole chain
const fern = schedule.plants.find((p) => p instanceof BostonFern);
console.log(
  `\n${fern.name} is a Fern? ${fern instanceof Fern} | TropicalPlant? ${fern instanceof TropicalPlant} | Succulent? ${fern instanceof Succulent}`
);

// Pretend some tasks were last done a while ago
const byName = (n) => schedule.plants.find((p) => p.name === n);
byName("Spike").tasks.get("water").lastDone = startOfDay(addDays(today, -30));
byName("Monty").tasks.get("mist").lastDone = startOfDay(addDays(today, -4));
byName("Basilio").tasks.get("water").lastDone = startOfDay(addDays(today, -3));

schedule.printReport(today);

byName("Spike").completeTask("water", today);
console.log("--- After watering Spike ---");
schedule.printReport(today);

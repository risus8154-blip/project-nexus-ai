import Phaser from "phaser";
import { CROPS, cropStage, emptyPlots, type CropId, type PlotState } from "./crops";
import { EventBus } from "./EventBus";

const COLORS = { grass: 0x74b95a, dark: 0x397a42, soil: 0x8c5a3c, soilLight: 0xb77b50, cream: 0xfff1c9, water: 0x8dd5e8, wood: 0xa66b42, outline: 0x553b2a };

export class FarmScene extends Phaser.Scene {
  private plots: PlotState[] = emptyPlots();
  private selected = 0;
  private selectedSeed: CropId = "sunflower";
  private inventory: Record<string, number> = {};
  private seeds: Record<string, number> = { sunflower: 4, wheat: 4, potato: 3, carrot: 2, tomato: 1 };
  private coins = 30;
  private xp = 0;
  private board!: Phaser.GameObjects.Container;
  constructor() { super("FarmScene"); }

  create() {
    this.cameras.main.setBackgroundColor("#8dd5e8");
    this.board = this.add.container(0, 0);
    this.drawWorld();
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      const localX = pointer.worldX - 104;
      const localY = pointer.worldY - 164;
      const col = Math.floor(localX / 76);
      const row = Math.floor(localY / 76);
      if (col >= 0 && col < 4 && row >= 0 && row < 4) {
        this.selected = row * 4 + col;
        EventBus.emit("plot-selected", this.selected, this.plots[this.selected], this.getSnapshot());
        this.drawWorld();
      }
    });
    this.time.addEvent({ delay: 1000, loop: true, callback: () => { this.drawWorld(); EventBus.emit("farm-state", this.getSnapshot()); } });
    EventBus.emit("farm-ready", this.getSnapshot());
  }

  getSnapshot() {
    return { plots: this.plots.map((plot) => ({ ...plot })), selected: this.selected, seeds: { ...this.seeds }, inventory: { ...this.inventory }, coins: this.coins, xp: this.xp, selectedSeed: this.selectedSeed };
  }
  selectSeed(id: CropId) { this.selectedSeed = id; EventBus.emit("farm-state", this.getSnapshot()); }
  buySeed(id: CropId) {
    const crop = CROPS.find((item) => item.id === id)!;
    if (this.coins < crop.seedCost) return { ok: false, message: "Not enough farm coins." };
    this.coins -= crop.seedCost; this.seeds[id] = (this.seeds[id] || 0) + 1;
    this.drawWorld(); EventBus.emit("farm-state", this.getSnapshot()); return { ok: true, message: crop.name + " seed added." };
  }
  plant() {
    const plot = this.plots[this.selected];
    if (plot.cropId) return { ok: false, message: "Choose an empty plot." };
    if ((this.seeds[this.selectedSeed] || 0) < 1) return { ok: false, message: "No seeds left. Visit the seed shop." };
    this.seeds[this.selectedSeed]--;
    this.plots[this.selected] = { cropId: this.selectedSeed, plantedAt: Date.now(), watered: false };
    this.changed(); return { ok: true, message: "Seed planted. Give it some water!" };
  }
  water() {
    const plot = this.plots[this.selected];
    if (!plot.cropId) return { ok: false, message: "Plant a seed first." };
    if (plot.watered) return { ok: false, message: "This crop is already watered." };
    plot.watered = true; this.changed(); return { ok: true, message: "Lovely! Your crop is watered." };
  }
  harvest() {
    const plot = this.plots[this.selected];
    if (!plot.cropId || cropStage(plot) !== 3) return { ok: false, message: "This crop is not ready yet." };
    if (!plot.watered) return { ok: false, message: "Water this crop before harvesting." };
    const crop = CROPS.find((item) => item.id === plot.cropId)!;
    this.inventory[crop.id] = (this.inventory[crop.id] || 0) + crop.harvest;
    this.coins += crop.harvest * 2; this.xp += crop.xp;
    this.plots[this.selected] = { cropId: null, plantedAt: null, watered: false };
    this.changed(); return { ok: true, message: `Harvested ${crop.harvest} ${crop.name}! +${crop.xp} XP` };
  }
  private changed() { this.drawWorld(); EventBus.emit("farm-state", this.getSnapshot()); }
  private drawWorld() {
    this.board.removeAll(true);
    const g = this.add.graphics();
    this.board.add(g);
    g.fillStyle(COLORS.grass); g.fillRect(0, 0, 560, 520);
    g.fillStyle(COLORS.dark, 0.24);
    for (let y = 18; y < 520; y += 42) for (let x = 14 + ((y / 42) % 2) * 18; x < 560; x += 48) g.fillRect(x, y, 3, 3);
    g.fillStyle(COLORS.water); g.fillRoundedRect(18, 28, 122, 70, 12);
    g.fillStyle(0xffffff, 0.35); g.fillRect(32, 42, 28, 4); g.fillRect(82, 69, 36, 4);
    g.fillStyle(COLORS.wood); g.fillRoundedRect(365, 24, 160, 104, 8);
    g.fillStyle(COLORS.outline); g.fillTriangle(350, 48, 445, 0, 540, 48);
    g.fillStyle(COLORS.cream); g.fillRect(425, 74, 34, 54); g.fillStyle(COLORS.outline); g.fillRect(437, 96, 5, 5);
    this.addLabel("NOVARA FARM", 389, 42, 12, COLORS.cream);
    for (let i = 0; i < 16; i++) {
      const col = i % 4; const row = Math.floor(i / 4);
      const x = 104 + col * 76; const y = 164 + row * 76;
      const plot = this.plots[i]; const stage = cropStage(plot);
      g.fillStyle(i === this.selected ? 0xf5c84b : COLORS.outline); g.fillRoundedRect(x - 3, y - 3, 70, 70, 7);
      g.fillStyle(COLORS.soil); g.fillRoundedRect(x, y, 64, 64, 5);
      g.fillStyle(COLORS.soilLight, 0.55); for (let k = 0; k < 4; k++) g.fillRect(x + 8 + k * 13, y + 12 + (k % 2) * 22, 5, 3);
      if (plot.cropId) this.drawCrop(g, plot.cropId, stage, x, y, plot.watered);
      else { g.fillStyle(0xffffff, 0.16); g.fillRect(x + 27, y + 27, 10, 10); }
    }
    this.addLabel("Tap a plot to select it", 174, 480, 12, COLORS.cream);
  }
  private drawCrop(g: Phaser.GameObjects.Graphics, id: CropId, stage: number, x: number, y: number, watered: boolean) {
    if (stage === 0) { g.fillStyle(0x6c9e43); g.fillRect(x + 30, y + 30, 5, 12); }
    if (stage >= 1) {
      g.fillStyle(COLORS.dark); g.fillRect(x + 30, y + 25, 4, 25);
      g.fillStyle(0x5b9d4d); g.fillRect(x + 17, y + 31, 15, 7); g.fillRect(x + 32, y + 35, 15, 7);
    }
    if (stage >= 2) {
      const crop = CROPS.find((item) => item.id === id)!;
      g.fillStyle(crop.color); g.fillRect(x + 24, y + 14, 17, 17); g.fillStyle(COLORS.cream); g.fillRect(x + 29, y + 19, 5, 5);
      if (id === "wheat") { g.fillRect(x + 20, y + 7, 4, 14); g.fillRect(x + 42, y + 8, 4, 14); }
    }
    if (watered) { g.fillStyle(COLORS.water); g.fillRect(x + 51, y + 7, 5, 8); }
  }
  private addLabel(text: string, x: number, y: number, size: number, color: number) {
    const label = this.add.text(x, y, text, { fontFamily: "monospace", fontSize: size, color: "#" + color.toString(16).padStart(6, "0"), fontStyle: "bold" });
    this.board.add(label);
  }
}
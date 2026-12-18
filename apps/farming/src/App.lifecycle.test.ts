import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");

describe("NOVARA Farming Phaser startup lifecycle", () => {
  it("subscribes to farm-ready before starting Phaser", () => {
    const subscription = app.indexOf('EventBus.on("farm-ready",onReady)');
    const constructor = app.indexOf("new PhaserRuntime.Game");
    expect(subscription).toBeGreaterThan(-1);
    expect(constructor).toBeGreaterThan(-1);
    expect(subscription).toBeLessThan(constructor);
  });

  it("marks the scene ready only after FarmScene emits farm-ready", () => {
    expect(app).toContain('const onReady = (state:Partial<Snapshot>)=>{');
    expect(app).toContain("setFarmSceneReady(true);");
    expect(app).toContain("setFarmSceneReady(false);");
  });

  it("merges Phaser partial snapshots without erasing server-owned farming metadata", () => {
    expect(app).toContain("const sync = (state:Partial<Snapshot>)=>setSnapshot(current=>({...current,...state}));");
    expect(app).toContain("const selected = (_index:number,_plot:PlotState,state:Partial<Snapshot>)=>setSnapshot(current=>({...current,...state}));");
  });
  it("waits for a ready scene before applying season, motion, time or server state", () => {
    expect(app).toContain("if(game&&farmSceneReady)scene()?.setSeason");
    expect(app).toContain("if(!game||!farmSceneReady)return;");
    expect(app).toContain("if(game&&farmSceneReady&&serverSnapshot)scene()?.applyServerSnapshot");
    expect(app).toContain("},[game,farmSceneReady]);");
  });

  it("removes every scene event listener and destroys the Phaser instance on cleanup", () => {
    expect(app).toContain('EventBus.off("farm-ready",onReady)');
    expect(app).toContain('EventBus.off("farm-state",sync)');
    expect(app).toContain('EventBus.off("plot-selected",selected)');
    expect(app).toContain("instance?.destroy(true);");
  });
  it("shows a diagnostic error instead of waiting forever for Phaser scene startup", () => {
    expect(app).toContain("FARM_SCENE_START_TIMEOUT");
    expect(app).toContain("window.setTimeout");
    expect(app).toContain("clearSceneReadyTimer();");
  });

  it("captures WebView runtime errors and unhandled startup rejections", () => {
    expect(app).toContain('window.addEventListener("error",onWindowError,true)');
    expect(app).toContain('window.addEventListener("unhandledrejection",onUnhandledRejection)');
    expect(app).toContain('window.removeEventListener("error",onWindowError,true)');
    expect(app).toContain('window.removeEventListener("unhandledrejection",onUnhandledRejection)');
    expect(app).toContain("FARM_WEBVIEW_RUNTIME");
    expect(app).toContain("FARM_WEBVIEW_REJECTION");
  });
});

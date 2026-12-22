import { describe, expect, it } from "vitest";
import { getAboutIconPath, buildMenuTemplate } from "../menu";
import type {
  MenuItemConstructorOptions,
  MenuItem,
  KeyboardEvent,
} from "electron";
import fs from "fs";

describe("macOS Menu & About Panel Configuration", () => {
  it("resolves the white brand mark icon path for About BillFlow", () => {
    const iconPath = getAboutIconPath();
    expect(iconPath).toBeDefined();
    expect(fs.existsSync(iconPath!)).toBe(true);
    expect(iconPath).toMatch(/logo-white\.png|BillFlow-Logo-White-Icon\.png/);
  });

  it("package.json author is set to Akatsuki-61", () => {
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf-8"));
    expect(pkg.author).toBe("Akatsuki-61");
    expect(pkg.name).toBe("billflow");
    expect(pkg.productName).toBe("BillFlow");
  });

  it("electron-builder.cjs includes logo-white.png in extraResources and copyright", () => {
    const config = fs.readFileSync("electron-builder.cjs", "utf-8");
    expect(config).toContain("logo-white.png");
    expect(config).toContain("Copyright © 2026 Akatsuki-61");
  });

  it("builds the macOS Application Menu with BillFlow, File, Edit, View, Tabs, Window", () => {
    const navigatedRoutes: string[] = [];
    const template = buildMenuTemplate(
      (route) => navigatedRoutes.push(route),
      true,
    );

    const menuLabels = template.map((m) => m.label);
    expect(menuLabels).toEqual([
      "BillFlow",
      "File",
      "Edit",
      "View",
      "Tabs",
      "Window",
    ]);

    // 1. App Menu items
    const appMenu = template.find((m) => m.label === "BillFlow");
    expect(appMenu).toBeDefined();
    const appSubmenu = appMenu!.submenu as MenuItemConstructorOptions[];
    const appLabels = appSubmenu.map(
      (i) => i.label || (i.role ? `role:${i.role}` : "separator"),
    );

    expect(appLabels).toContain("About BillFlow");
    expect(appLabels).toContain("Settings...");
    expect(appLabels).toContain("Check for Updates...");
    expect(appLabels).not.toContain("Services"); // Services replaced by Settings

    const settingsItem = appSubmenu.find((i) => i.label === "Settings...");
    expect(settingsItem?.accelerator).toBe("CmdOrCtrl+,");
    settingsItem?.click?.({} as MenuItem, undefined, {} as KeyboardEvent);
    expect(navigatedRoutes).toContain("/settings");

    // 2. File Menu items
    const fileMenu = template.find((m) => m.label === "File");
    expect(fileMenu).toBeDefined();
    const fileSubmenu = fileMenu!.submenu as MenuItemConstructorOptions[];
    const newInvoiceItem = fileSubmenu.find((i) => i.label === "New Invoice");
    expect(newInvoiceItem?.accelerator).toBe("CmdOrCtrl+N");
    newInvoiceItem?.click?.({} as MenuItem, undefined, {} as KeyboardEvent);
    expect(navigatedRoutes).toContain("/invoices?new=1");

    // 3. Tabs Menu items
    const tabsMenu = template.find((m) => m.label === "Tabs");
    expect(tabsMenu).toBeDefined();
    const tabsSubmenu = tabsMenu!.submenu as MenuItemConstructorOptions[];

    const expectedTabs = [
      { label: "Dashboard", accelerator: "CmdOrCtrl+1", route: "/" },
      { label: "Clients", accelerator: "CmdOrCtrl+2", route: "/clients" },
      { label: "Catalog", accelerator: "CmdOrCtrl+3", route: "/catalog" },
      { label: "Invoices", accelerator: "CmdOrCtrl+4", route: "/invoices" },
      { label: "Expenses", accelerator: "CmdOrCtrl+5", route: "/expenses" },
      {
        label: "Outsourcing",
        accelerator: "CmdOrCtrl+6",
        route: "/outsourcing",
      },
      { label: "Tasks", accelerator: "CmdOrCtrl+7", route: "/tasks" },
      { label: "Analytics", accelerator: "CmdOrCtrl+8", route: "/analytics" },
      { label: "Support", route: "/support" },
    ];

    expect(
      tabsSubmenu
        .filter((i) => i.type !== "separator")
        .map((i) => i.label),
    ).toEqual(expectedTabs.map((t) => t.label));

    expectedTabs.forEach(({ label, accelerator, route }) => {
      const item = tabsSubmenu.find((i) => i.label === label);
      expect(item, `Tab item "${label}" should exist`).toBeDefined();
      if (accelerator) {
        expect(item?.accelerator).toBe(accelerator);
      }
      navigatedRoutes.length = 0;
      item?.click?.({} as MenuItem, undefined, {} as KeyboardEvent);
      expect(navigatedRoutes).toContain(route);
    });
  });

  it("widget definitions contain updated financial title and description for audience-growth-chart", async () => {
    const { WIDGET_CATALOG } = await import(
      "../../src/lib/widgets/widgetDefinitions"
    );
    const chart = WIDGET_CATALOG.find((w) => w.id === "audience-growth-chart");
    expect(chart).toBeDefined();
    expect(chart?.title).toBe("Collections & Net Cashflow");
    expect(chart?.description).toContain("Recorded payments");
  });

  it("omits reload and toggleDevTools entries in packaged View menus", () => {
    const template = buildMenuTemplate(() => {}, true, undefined, false);
    const viewMenu = template.find((m) => m.label === "View");
    const roles = (viewMenu?.submenu as MenuItemConstructorOptions[]).map(
      (item) => item.role,
    );
    expect(roles).not.toContain("toggleDevTools");
    expect(roles).not.toContain("reload");
    expect(roles).not.toContain("forceReload");
  });

  it("provides Settings in File menu and About/Updates in Help menu on Windows and Linux", () => {
    const navigated: string[] = [];
    const template = buildMenuTemplate((route) => navigated.push(route), false);
    expect(template.map((m) => m.label)).toEqual([
      "File",
      "Edit",
      "View",
      "Tabs",
      "Window",
      "Help",
    ]);

    const fileMenu = template.find((m) => m.label === "File");
    const fileItems = fileMenu!.submenu as MenuItemConstructorOptions[];
    const settingsItem = fileItems.find((i) => i.label === "Settings...");
    expect(settingsItem?.accelerator).toBe("CmdOrCtrl+,");
    settingsItem?.click?.({} as MenuItem, undefined, {} as KeyboardEvent);
    expect(navigated).toContain("/settings");

    const helpMenu = template.find((m) => m.label === "Help");
    const helpLabels = (helpMenu!.submenu as MenuItemConstructorOptions[]).map(
      (i) => i.label,
    );
    expect(helpLabels).toContain("Check for Updates...");
    expect(helpLabels).toContain("About BillFlow");
  });

  it("invokes the in-app update dialog callback from both macOS BillFlow menu and Windows Help menu", () => {
    let macCalls = 0;
    const macTemplate = buildMenuTemplate(
      () => {},
      true,
      undefined,
      false,
      () => {
        macCalls += 1;
      },
    );
    const macAppMenu = macTemplate.find((m) => m.label === "BillFlow");
    const macUpdateItem = (
      macAppMenu!.submenu as MenuItemConstructorOptions[]
    ).find((i) => i.label === "Check for Updates...");
    macUpdateItem?.click?.({} as MenuItem, undefined, {} as KeyboardEvent);
    expect(macCalls).toBe(1);

    let winCalls = 0;
    const winTemplate = buildMenuTemplate(
      () => {},
      false,
      undefined,
      false,
      () => {
        winCalls += 1;
      },
    );
    const winHelpMenu = winTemplate.find((m) => m.label === "Help");
    const winUpdateItem = (
      winHelpMenu!.submenu as MenuItemConstructorOptions[]
    ).find((i) => i.label === "Check for Updates...");
    winUpdateItem?.click?.({} as MenuItem, undefined, {} as KeyboardEvent);
    expect(winCalls).toBe(1);
  });
});

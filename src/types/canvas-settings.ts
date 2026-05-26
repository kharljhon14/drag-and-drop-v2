export interface CanvasSettingsClass {
  name: string;
}

export interface CanvasSettingsStylesheet {
  name: string;
  url: string;
}

export interface CanvasSettingsScript {
  name: string;
  url: string;
}

export interface CanvasSettings {
  classLists: CanvasSettingsClass[];
  styleSheets: CanvasSettingsStylesheet[];
  scripts: CanvasSettingsScript[];
  showSiteCSS: boolean;
  showSiteJS: boolean;
  showGlobalHeadTags: boolean;
  globalHeadTags: {
    type: string;
    attributes: Record<string, string>;
    enabled?: boolean;
  }[];
  customHeadTags: string;
}

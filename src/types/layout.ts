export type LayoutTree = Record<string, LayoutNode>;

export interface LayoutNode {
  name: string;
  html: string;
  children?: Record<string, ContentNode | DesignColumnsNode | DesignNode>;
}

export interface ContentNode {
  icon?: string;
  model?: string;
  name: string;
  type:
    | 'text'
    | 'textarea'
    | 'block'
    | 'image'
    | 'images'
    | 'video'
    | 'embed'
    | 'wysiwyg_basic'
    | 'wysiwyg_advanced'
    | 'article_writer'
    | 'rich'
    | 'link'
    | 'date'
    | 'number'
    | 'currency';
  html: string;
  description?: string;
  draggable?: boolean;
  content?: string;
  position: number;
  fullName: string;
  htmlElement?: string;
  styles?: Record<string, string>;
  primarytype: 'content';
  newLoc: string;
  oldLoc: string;
  classes?: string;
  id?: string;
  contentOverride?: boolean;
  manualContent?: string;
  blockFieldsReadOnly?: boolean;
}

export interface DesignColumnsNode {
  uid: string;
  name: string;
  type: 'columns';
  classes: string;
  html: string;
  preview?: string;
  droppable: boolean;
  numberOfColumns?: number;
  widthPerColumns?: string;
  groupCategory?: string;
  group?: string;
  columns: ColumnConfig[];
  position: number;
  fullName: string;
  primarytype: 'design';
  newLoc: string;
  oldLoc: string;

  children?: Record<string, ColumnSlotNode>;
}

// Column config template (from the "columns" array)
export interface ColumnConfig {
  width: string;
  html: string;
  classes: string;
  droppable: boolean;
}

export interface LayoutRowDefinition {
  columns: ColumnConfig[];
}

// A specific column instance (the `children` of the columns design node)
export interface ColumnSlotNode {
  width: string;
  html: string;
  classes: string;
  droppable: boolean;
  // a slot holds content nodes
  children?: Record<string, ContentNode | DesignColumnsNode | DesignNode>;
}

export interface DesignNode {
  uid: string;
  name: string;
  type: 'design';
  html: string;
  preview?: string;
  classes?: string;
  droppable?: boolean;
  position: number;
  fullName: string;
  primarytype: 'design';
  newLoc: string;
  oldLoc: string;
}

export interface LayoutDefinition {
  uid: string;
  name: string;
  type: 'columns' | 'design';
  classes?: string;
  html: string;
  preview: string;
  droppable?: boolean;
  numberOfColumns?: number;
  rows?: number;
  widthPerColumns?: string;
  groupCategory?: string;
  group?: string;
  columns?: Array<{
    width: string | number;
    html: string;
    classes: string;
    droppable: boolean;
  }>;
  rowLayouts?: LayoutRowDefinition[];
}
export type LayoutColumn = {
  id: string;
  width: number;
  classes: string;
  droppable: boolean;
};

export type LayoutsMap = Record<string, LayoutDefinition>;

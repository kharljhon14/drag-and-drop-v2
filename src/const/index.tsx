import { Heading, Image, SquareCode, TableCellsMerge, TextAlignStart, Video } from 'lucide-react';
import type { JSX } from 'react';

import type { LayoutDefinition } from '@/types/layout';


export const PREVIEW_LOCK_PASSWORD_KEY = 'preview_lock_password';

export interface ColumnSettings {
  classes?: string;
  inlineStyle?: string;
  htmlId?: string;
}

export interface DataElement {
  id: string;
  name: string;
  primarytype: string;
  type: string;
  icon: JSX.Element;
  instanceKey?: string;
  preview?: string;
  parentColumnId?: string;
  classes?: string;
  layoutUid?: string;
  layoutRows?: number;
  layoutRowIndex?: number;
  layoutRowLayouts?: LayoutDefinition['rowLayouts'];
  layoutColumns?: LayoutDefinition['columns'];
  columnSettings?: ColumnSettings[];

  obj: {
    description: string;
    draggable: boolean;
    html: JSX.Element;
    htmlString?: string;
    templateHtmlString?: string;
    name: string;
    type: string;
    content: string;
    templateContent?: string;
    className?: string;
    htmlId?: string;
    inlineStyle?: string;
    previewImage?: string;
    modelZuid?: string;
    blockName?: string;
    blockVariantZuid?: string;
    blockVariantVersion?: number;
    blockFieldsReadOnly?: boolean;
    blockHasMissingRequiredFields?: boolean;
    contentOverride?: boolean;
    manualContent?: string;
  };
}

export const TEXT_ELEMENTS: DataElement[] = [
  {
    id: 'content:text',
    name: 'Heading',
    primarytype: 'content',
    icon: <Heading />,
    type: 'text',
    obj: {
      description: '',
      draggable: true,
      html: <h1>Heading 1</h1>,
      name: 'Heading',
      type: 'content',
      content: 'Heading 1'
    }
  },
  {
    id: 'content:textarea',
    name: 'Paragraph',
    primarytype: 'content',
    type: 'textarea',
    icon: <TextAlignStart />,
    obj: {
      description: '',
      draggable: true,
      html: (
        <p>
          Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt
          ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation
          ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in
          reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur
          sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id
          est laborum.
        </p>
      ),
      name: 'Paragraph',
      type: 'content',
      content:
        'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.'
    }
  },
  {
    id: 'content:wysiwyg_basic',
    name: 'WYSIWYG',
    primarytype: 'content',
    type: 'wysiwyg_basic',
    icon: <TableCellsMerge />,
    obj: {
      description: '',
      draggable: true,
      html: (
        <p>
          Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt
          ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation
          ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in
          reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur
          sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id
          est laborum.
        </p>
      ),
      name: 'WYSIWYG',
      type: 'content',
      content:
        'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.'
    }
  }
];

export const MEDIA_ELEMENTS: DataElement[] = [
  {
    id: 'content:images',
    name: 'Image',
    primarytype: 'content',
    type: 'image',
    icon: <Image />,
    obj: {
      description: '',
      draggable: true,
      html: (
        <div className="flex items-center justify-center">
          <img
            src="/images/images-placeholder.jpg"
            alt="Image placeholder"
          />
        </div>
      ),
      name: 'Image',
      type: 'content',
      content: '/images/images-placeholder.jpg'
    }
  },
  {
    id: 'content:video',
    name: 'Video',
    primarytype: 'content',
    type: 'video',
    icon: <Video />,
    obj: {
      description: '',
      draggable: true,
      html: (
        <div className="flex items-center justify-center">
          <img
            src="/images/video-placeholder.jpg"
            alt="Video placeholder"
          />
        </div>
      ),
      name: 'Video',
      type: 'content',
      content: '/images/video-placeholder.jpg'
    }
  },
  {
    id: 'content:embed',
    name: 'Embed',
    primarytype: 'content',
    type: 'embed',
    icon: <SquareCode />,
    obj: {
      description: '',
      draggable: true,
      html: (
        <div className="flex items-center justify-center">
          <img
            className="mx-auto"
            src="/images/embed-placeholder.jpg"
            alt="Embed placeholder"
          />
        </div>
      ),
      name: 'Embed',
      type: 'content',
      content: '<img class="mx-auto" src="/images/embed-placeholder.jpg" alt="Embed placeholder" />'
    }
  }
];

export const ELEMENTS = [...TEXT_ELEMENTS, ...MEDIA_ELEMENTS];

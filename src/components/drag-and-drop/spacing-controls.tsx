import type { ChangeEvent, CSSProperties } from 'react';

import { Input } from '../ui/input';
import { Label } from '../ui/label';

interface Props {
  values: CSSProperties;
  onChange: (key: keyof CSSProperties, value: string) => void;
}

const toStringValue = (value: CSSProperties[keyof CSSProperties]) => {
  if (value === undefined || value === null) return '';
  if (typeof value === 'number') return String(value);
  return String(value);
};

const toNumberValue = (value: CSSProperties[keyof CSSProperties]) => {
  if (value === undefined || value === null) return '';
  const raw = String(value);
  return raw.replace('px', '');
};

export default function SpacingControls({ values, onChange }: Props) {
  const widthValue = toStringValue(values.width);
  const heightValue = toStringValue(values.height);
  const marginTop = toNumberValue(values.marginTop);
  const marginRight = toNumberValue(values.marginRight);
  const marginBottom = toNumberValue(values.marginBottom);
  const marginLeft = toNumberValue(values.marginLeft);
  const paddingTop = toNumberValue(values.paddingTop);
  const paddingRight = toNumberValue(values.paddingRight);
  const paddingBottom = toNumberValue(values.paddingBottom);
  const paddingLeft = toNumberValue(values.paddingLeft);

  const onPxChange =
    (key: keyof CSSProperties) => (event: ChangeEvent<HTMLInputElement>) => {
      const next = event.target.value;
      onChange(key, next ? `${next}px` : '');
    };

  return (
    <div className="space-y-3">
      <Label className="text-xs font-semibold">Spacing</Label>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs mb-1 text-muted-foreground">Width</Label>
          <Input
            value={widthValue}
            placeholder="auto / 100%"
            onChange={(event) => onChange('width', event.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs mb-1 text-muted-foreground">Height</Label>
          <Input
            value={heightValue}
            placeholder="auto / 200px"
            onChange={(event) => onChange('height', event.target.value)}
          />
        </div>
      </div>

      <div>
        <Label className="text-xs mb-1 text-muted-foreground">Margin (px)</Label>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            value={marginTop}
            placeholder="Top"
            onChange={onPxChange('marginTop')}
          />
          <Input
            type="number"
            value={marginRight}
            placeholder="Right"
            onChange={onPxChange('marginRight')}
          />
          <Input
            type="number"
            value={marginBottom}
            placeholder="Bottom"
            onChange={onPxChange('marginBottom')}
          />
          <Input
            type="number"
            value={marginLeft}
            placeholder="Left"
            onChange={onPxChange('marginLeft')}
          />
        </div>
      </div>

      <div>
        <Label className="text-xs mb-1 text-muted-foreground">Padding (px)</Label>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            value={paddingTop}
            placeholder="Top"
            onChange={onPxChange('paddingTop')}
          />
          <Input
            type="number"
            value={paddingRight}
            placeholder="Right"
            onChange={onPxChange('paddingRight')}
          />
          <Input
            type="number"
            value={paddingBottom}
            placeholder="Bottom"
            onChange={onPxChange('paddingBottom')}
          />
          <Input
            type="number"
            value={paddingLeft}
            placeholder="Left"
            onChange={onPxChange('paddingLeft')}
          />
        </div>
      </div>
    </div>
  );
}

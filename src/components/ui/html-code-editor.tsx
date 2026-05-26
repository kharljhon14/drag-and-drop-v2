import { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { html } from '@codemirror/lang-html';
import { vscodeDark, vscodeLight } from '@uiw/codemirror-theme-vscode';

import { cn } from '@/lib/utils';
import { useTheme } from '@/hooks/use-theme';

interface Props {
  value: string;
  onChange: (next: string) => void;
  height?: string;
  className?: string;
}

export function HtmlCodeEditor({ value, onChange, height = '320px', className }: Props) {
  const extensions = useMemo(() => [html()], []);
  const { isDark } = useTheme();

  return (
    <div
      className={cn(
        'min-w-0 w-full overflow-hidden rounded-md border border-border/70 bg-background',
        '[&_.cm-editor]:w-full [&_.cm-editor]:max-w-full [&_.cm-scroller]:max-w-full',
        className
      )}
    >
      <CodeMirror
        value={value}
        width="100%"
        height={height}
        extensions={extensions}
        theme={isDark ? vscodeDark : vscodeLight}
        basicSetup={{
          lineNumbers: true,
          highlightActiveLine: true,
          foldGutter: true
        }}
        onChange={(next) => onChange(next)}
      />
    </div>
  );
}

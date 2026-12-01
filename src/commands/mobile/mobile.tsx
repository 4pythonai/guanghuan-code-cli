import * as React from 'react';
import { Pane } from '../../components/design-system/Pane.js';
import type { KeyboardEvent } from '../../ink/events/keyboard-event.js';
import { Box, Text } from '../../ink.js';
import { useKeybinding } from '../../keybindings/useKeybinding.js';
import type { LocalJSXCommandOnDone } from '../../types/command.js';
type Platform = 'ios' | 'android';
type Props = {
  onDone: () => void;
};
const PLATFORMS: Record<Platform, {
  url: string;
}> = {
  ios: {
    url: 'https://apps.apple.com/app/claude-by-anthropic/id6473753684'
  },
  android: {
    url: 'https://play.google.com/store/apps/details?id=com.anthropic.claude'
  }
};
// QR display was removed with the qrcode dependency; show the URL directly.
function MobileUrlView(t0) {
  const {
    onDone
  } = t0;
  const [platform, setPlatform] = useState("ios");
  const {
    url
  } = PLATFORMS[platform];
  const handleClose = () => {
    onDone();
  };
  useKeybinding("confirm:no", handleClose, {
    context: "Confirmation"
  });
  function handleKeyDown(e) {
    if (e.key === "q" || e.ctrl && e.key === "c") {
      e.preventDefault();
      onDone();
      return;
    }
    if (e.key === "tab" || e.key === "left" || e.key === "right") {
      e.preventDefault();
      setPlatform(prev => (prev === "ios" ? "android" : "ios"));
    }
  }
  return <Pane>
      <Box flexDirection="column" tabIndex={0} autoFocus onKeyDown={handleKeyDown}>
        <Text bold={platform === "ios"} underline={platform === "ios"}>iOS</Text>
        <Text dimColor>{" / "}</Text>
        <Text bold={platform === "android"} underline={platform === "android"}>Android</Text>
        <Text dimColor>(tab to switch, esc to close)</Text>
        <Text dimColor>{url}</Text>
      </Box>
    </Pane>;
}
import { useCallback, useState } from 'react';
export async function call(onDone: LocalJSXCommandOnDone): Promise<React.ReactNode> {
  return <MobileUrlView onDone={onDone} />;
}

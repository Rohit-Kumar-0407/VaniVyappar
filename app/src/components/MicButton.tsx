/** Red microphone button - signature visual element (Phase 6). */

import React from "react";
import { TouchableOpacity, Text, StyleSheet } from "react-native";

type Props = {
  onPress: () => void;
  label?: string;
  recording?: boolean;
};

export default function MicButton({ onPress, label = "Speak", recording }: Props) {
  return (
    <TouchableOpacity
      style={[styles.button, recording && styles.recording]}
      onPress={onPress}
      accessible
      accessibilityLabel={label}
    >
      <Text style={[styles.text, recording && styles.recordingText]}>
        {recording ? "⏹️" : "🎙️"}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { width: 88, height: 88, borderRadius: 44, backgroundColor: "#DC3838", alignItems: "center", justifyContent: "center" },
  recording: { backgroundColor: "#B02A2A" },
  text: { fontSize: 32 },
  recordingText: { fontSize: 32 },
});

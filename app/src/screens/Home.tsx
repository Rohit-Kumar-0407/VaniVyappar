/** Home screen: greeting, today summary, mic button, mode toggle, language selector, drafts, typing fallback (Phase 6). */

import React from "react";
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from "react-native";

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Namaskar, Kirana Wholesalers</Text>
      <Text style={styles.muted}>Today: 0 orders • 0 deliveries due • 0 low-stock</Text>
      <TouchableOpacity style={styles.mic} accessible={true} accessibilityLabel="Record voice">
        <Text style={styles.micText}>🎙️</Text>
      </TouchableOpacity>
      <Text style={styles.muted}>Short Orders / Large Orders toggle • Hindi / English / Hinglish</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#fff" },
  greeting: { fontSize: 20, fontWeight: "600", marginBottom: 8 },
  muted: { color: "#666", marginBottom: 12 },
  mic: { width: 88, height: 88, borderRadius: 44, backgroundColor: "#DC3838", alignItems: "center", justifyContent: "center", marginVertical: 12 },
  micText: { fontSize: 32 },
});

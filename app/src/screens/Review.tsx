/** Editable review screen (Phase 6). */

import React from "react";
import { View, Text, StyleSheet } from "react-native";

export default function ReviewScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Review</Text>
      <Text>Editable review screen (implemented in Phase 6).</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#fff" },
  title: { fontSize: 20, fontWeight: "600" },
});

/** Deliveries screen stub (Phase 6). */

import React from "react";
import { View, Text, StyleSheet } from "react-native";

export default function DeliveriesScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Deliveries</Text>
      <Text>Today / Tomorrow / Upcoming.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#fff" },
  title: { fontSize: 20, fontWeight: "600" },
});

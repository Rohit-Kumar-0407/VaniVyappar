/** Inventory screen stub (Phase 6). */

import React from "react";
import { View, Text, StyleSheet } from "react-native";

export default function InventoryScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Inventory</Text>
      <Text>Product list with on-hand / reserved / available stock.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#fff" },
  title: { fontSize: 20, fontWeight: "600" },
});

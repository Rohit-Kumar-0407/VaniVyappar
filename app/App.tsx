import React from "react";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/stack";
import { View, Text, Button } from "react-native";

import HomeScreen from "./src/screens/Home";
import InventoryScreen from "./src/screens/Inventory";
import OrdersScreen from "./src/screens/Orders";
import DeliveriesScreen from "./src/screens/Deliveries";
import ActivityScreen from "./src/screens/Activity";
import ReviewScreen from "./src/screens/Review";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function Root() {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Root">
          {() => (
            <Tab.Navigator>
              <Tab.Screen name="Home" component={HomeScreen} />
              <Tab.Screen name="Inventory" component={InventoryScreen} />
              <Tab.Screen name="Orders" component={OrdersScreen} />
              <Tab.Screen name="Deliveries" component={DeliveriesScreen} />
              <Tab.Screen name="Activity" component={ActivityScreen} />
            </Tab.Navigator>
          )}
        </Stack.Screen>
        <Stack.Screen name="Review" component={ReviewScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <>
      <StatusBar style="auto" />
      <Root />
    </>
  );
}

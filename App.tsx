import React, { useEffect, useRef, useState } from 'react';
import { CommonActions, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';

import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LaunchAnimation } from './src/components/LaunchAnimation';
import { AuthTransition } from './src/components/AuthTransition';
import { initFeedback } from './src/utils/feedback';
import { LoginPromptProvider } from './src/components/LoginPrompt';
import { navigationRef } from './src/navigation/navigationRef';

// ── Screen imports ────────────────────────────────────────────────────────────
import LoginScreen from './src/screens/LoginScreen';
import OTPScreen from './src/screens/OTPScreen';
import HomeScreen from './src/screens/HomeScreen';
import GarageScreen from './src/screens/GarageScreen';
import BookingScreen from './src/screens/BookingScreen';
import BookingsListScreen from './src/screens/BookingListScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import BikeFormScreen from './src/screens/BikeFormScreen';
import AddressFormScreen from './src/screens/AddressFormScreen';
import EmergencyScreen from './src/screens/EmergencyScreen';

// Keep the (plain black) native splash up until LaunchAnimation takes over.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Preload sounds once so they play without delay
initFeedback();

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const queryClient = new QueryClient({
  
  defaultOptions: {
    queries: { 
      staleTime: 1000 * 60 * 5, 
      gcTime: 1000 * 60 * 30, 
      // Don't retry auth errors; retry other failures (e.g. flaky mobile network) up to twice
      retry: (failureCount, error: any) => {
        const status = error?.response?.status;
        if (status === 401 || status === 403) return false;
        return failureCount < 2;
      },
    },
  },
});

function TabNavigator() {
  const insets = useSafeAreaInsets();
  const bottomInset = insets.bottom;

  return (
    <Tab.Navigator
      sceneContainerStyle={{ backgroundColor: '#050505' }}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: '#A6F400',
        tabBarInactiveTintColor: '#8B948C',
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '700',
          marginTop: 2,
        },
        tabBarItemStyle: {
          paddingTop: 6,
        },
        tabBarStyle: {
          backgroundColor: '#0D0F10',
          borderTopColor: '#23272A',
          borderTopWidth: 1,
          height: 58 + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset > 0 ? bottomInset : 8,
        },
        tabBarIcon: ({ focused, color, size }) => {
          const icons: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
            Home: focused ? 'home' : 'home-outline',
            Garage: focused ? 'bicycle' : 'bicycle-outline',
            Book: focused ? 'add-circle' : 'add-circle-outline',
            Bookings: focused ? 'receipt' : 'receipt-outline',
          };

          return (
            <Ionicons
              name={icons[route.name] ?? 'home'}
              size={focused ? size + 1 : size}
              color={color}
            />
          );
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen
        name="Garage"
        component={GarageScreen}
        options={{ title: 'My Vehicles' }}
      />
      <Tab.Screen
        name="Book"
        component={BookingScreen}
        options={{ title: 'Book Now' }}
      />
      <Tab.Screen
        name="Bookings"
        component={BookingsListScreen}
        options={{ title: 'Status' }}
      />
    </Tab.Navigator>
  );
}

function AppStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#050505' },
      }}
    >
      <Stack.Screen name="Tabs" component={TabNavigator} />

      <Stack.Screen name="Profile" component={ProfileScreen} />

      <Stack.Screen name="Emergency" component={EmergencyScreen} />

      
      <Stack.Screen
        name="BikeForm"
        component={BikeFormScreen}
        options={({ route }: any) => ({
          headerShown: true,
          title: route.params?.bike ? 'Edit Bike' : 'Add Bike',
          headerBackTitle: 'Back',
          headerTintColor: '#F5F7F2',
          headerStyle: { backgroundColor: '#050505' },
          headerShadowVisible: false,
          headerTitleStyle: { color: '#F5F7F2', fontWeight: '700' },
          contentStyle: { backgroundColor: '#050505' },
        })}
      />

      <Stack.Screen
        name="AddressForm"
        component={AddressFormScreen}
        options={({ route }: any) => ({
          headerShown: true,
          title: route.params?.address ? 'Edit Address' : 'Add Address',
          headerBackTitle: 'Back',
          headerTintColor: '#F5F7F2',
          headerStyle: { backgroundColor: '#050505' },
          headerShadowVisible: false,
          headerTitleStyle: { color: '#F5F7F2', fontWeight: '700' },
          contentStyle: { backgroundColor: '#050505' },
        })}
      />

      {/* Login is now reachable from inside the app instead of being a wall */}
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="OTP" component={OTPScreen} />
    </Stack.Navigator>
  );
}

// Screens that only make sense while signed out
const AUTH_SCREENS = ['Login', 'OTP'];

function Navigation() {
  const { loading, isAuthenticated } = useAuth();
  const [showLaunch, setShowLaunch] = useState(true);

  const wasAuthenticated = useRef(isAuthenticated);

  useEffect(() => {
    const was = wasAuthenticated.current;
    wasAuthenticated.current = isAuthenticated;
    if (!navigationRef.isReady()) return;

    // Signed out (logout, account deletion or expired session): drop the old
    // user's cached data and send them to Login, with Home underneath for Back.
    if (was && !isAuthenticated) {
      queryClient.clear();
      navigationRef.dispatch(
        CommonActions.reset({ index: 1, routes: [{ name: 'Tabs' }, { name: 'Login' }] })
      );
      return;
    }

    // Signed in (OTP, Apple, Google or dev login): drop Login/OTP from the stack
    // so the user lands back where they were — not on the OTP screen. Runs behind
    // the AuthTransition overlay, so the switch isn't visible.
    if (!isAuthenticated) return;
    const state = navigationRef.getRootState();
    const routes = state.routes.filter((r) => !AUTH_SCREENS.includes(r.name));
    if (routes.length === state.routes.length || routes.length === 0) return;
    navigationRef.dispatch(
      CommonActions.reset({ ...state, routes, index: routes.length - 1 })
    );
  }, [isAuthenticated]);

  return (
    <>
      {loading ? (
        // Plain black while the saved session loads — LaunchAnimation covers it
        <View style={{ flex: 1, backgroundColor: '#050505' }} />
      ) : (
        <NavigationContainer ref={navigationRef}>
          {/* Guests and logged-in users both get the full app */}
          <LoginPromptProvider>
            <AppStack />
          </LoginPromptProvider>
        </NavigationContainer>
      )}

      {/* After-login logo animation (Login → Home) */}
      <AuthTransition />

      {/* App-open animation; stays on top until the session has loaded */}
      {showLaunch && (
        <LaunchAnimation ready={!loading} onFinish={() => setShowLaunch(false)} />
      )}
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Navigation />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
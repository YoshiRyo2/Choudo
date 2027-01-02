import { useFonts } from 'expo-font';
import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { MascotHeadContext } from '@/components/mannequin/head-context';
import { GarmentLookupContext, useGarmentLookup } from '@/hooks/use-fetched';
import { useHead } from '@/hooks/use-head';
import { StartedProvider } from '@/hooks/use-started';
import { runMigrations } from '@/storage/kv';
import { colors } from '@/theme';
import { FONT_FILES } from '@/theme/font-files';

// Before anything reads storage: move data saved under older keys to the current ones.
runMigrations();
SplashScreen.preventAutoHideAsync();
// Explore's wall keeps its photos decoded (1.5 MB for a small one, 5 MB for a wide one), and the phone sets no limit of its
// own: this is about the three screens of wall that are drawn at a time. Android sizes its own, and has no such setting.
if (Platform.OS === 'ios') Image.configureCache({ maxMemoryCost: 64 * 1024 * 1024 });

/** The iPhone's own bar with only the way back in it: the page's headline is its title. */
const OVER_YOUR_SIZE = {
  headerShown: true,
  title: '',
  headerBackTitle: 'Your size',
  headerTintColor: colors.ink,
  headerStyle: { backgroundColor: colors.bg },
  headerShadowVisible: false,
};

export default function RootLayout() {
  const [head] = useHead();
  // Garments read from pasted links are found everywhere a seed garment is.
  const garments = useGarmentLookup();
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  // A font that fails to load falls back to the system font rather than a stuck splash.
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    // Gestures (For you's tag) only reach views under this root.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <MascotHeadContext.Provider value={head}>
        <GarmentLookupContext.Provider value={garments}>
        <StartedProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
          }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="fitting-room" />
          <Stack.Screen name="body" />
          <Stack.Screen name="height" options={OVER_YOUR_SIZE} />
          <Stack.Screen name="mens" options={OVER_YOUR_SIZE} />
          <Stack.Screen name="shops" options={OVER_YOUR_SIZE} />
          <Stack.Screen
            name="shop/[key]"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.75, 1],
              contentStyle: { backgroundColor: colors.surface },
            }}
          />
          <Stack.Screen name="fit-reference" />
          {/* A piece's page, full screen over the tabs (its own Back button on the photo). */}
          <Stack.Screen name="item/[id]" />
          <Stack.Screen
            name="why/[id]"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.75, 1],
              contentStyle: { backgroundColor: colors.surface },
            }}
          />
          <Stack.Screen
            name="fit-details"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.75, 1],
              contentStyle: { backgroundColor: colors.surface },
            }}
          />
          <Stack.Screen
            name="save-outfit"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.35],
              contentStyle: { backgroundColor: colors.surface },
            }}
          />
          <Stack.Screen
            name="folder/[id]"
            options={{ headerShown: true, headerTintColor: colors.ink, headerStyle: { backgroundColor: colors.bg }, headerShadowVisible: false }}
          />
          <Stack.Screen
            name="folder-picker"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.5, 1],
              contentStyle: { backgroundColor: colors.surface },
            }}
          />
          <Stack.Screen
            name="share-outfit"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.9],
              contentStyle: { backgroundColor: colors.surface },
            }}
          />
          <Stack.Screen
            name="about"
            options={{
              presentation: 'formSheet',
              sheetGrabberVisible: true,
              sheetAllowedDetents: [0.6, 1],
              contentStyle: { backgroundColor: colors.bg },
            }}
          />
        </Stack>
        </StartedProvider>
        </GarmentLookupContext.Provider>
      </MascotHeadContext.Provider>
    </GestureHandlerRootView>
  );
}

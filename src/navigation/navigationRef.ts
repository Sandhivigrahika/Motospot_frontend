import { createNavigationContainerRef } from '@react-navigation/native';

// Lets code outside a screen (like the login prompt) navigate
export const navigationRef = createNavigationContainerRef<any>();

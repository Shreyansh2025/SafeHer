import * as Location from 'expo-location';
import { DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectSocket, joinEmergency, onEmergencyEnded, sendLocation } from './socket';
import { ACTIVE_SOS_STORAGE_KEY, stopSOSAlarm } from './sosAudioService';

let locationSubscription = null;
let activeEmergencyId = null;
let unsubscribeEmergencyEnded = null;

const bindEmergencyEndedCleanup = () => {
  if (unsubscribeEmergencyEnded) return;
  unsubscribeEmergencyEnded = onEmergencyEnded((payload = {}) => {
    if (
      activeEmergencyId != null &&
      payload?.emergencyId != null &&
      Number(payload.emergencyId) !== Number(activeEmergencyId)
    ) {
      return;
    }
    stopEmergencyLocationTracking();
    void AsyncStorage.removeItem(ACTIVE_SOS_STORAGE_KEY).catch(() => {});
    void stopSOSAlarm();
    DeviceEventEmitter.emit('safeher:sos-resolved', {
      emergencyId: payload?.emergencyId ?? activeEmergencyId,
      fromServer: true,
    });
  });
};


// =========================================================
// START EMERGENCY LOCATION TRACKING
// =========================================================

export const startEmergencyLocationTracking = async (
  emergencyId
) => {

  if (!emergencyId) {
    throw new Error(
      'Emergency ID is required'
    );
  }


  // Already tracking this emergency
  if (
    locationSubscription &&
    activeEmergencyId === emergencyId
  ) {

    console.log(
      `⚠️ Already tracking Emergency ${emergencyId}`
    );

    return;
  }


  // Stop any previous tracker
  stopEmergencyLocationTracking();


  try {

    // Check permission
    let { status } =
      await Location.getForegroundPermissionsAsync();


    // Request permission when needed
    if (status !== 'granted') {

      const permission =
        await Location.requestForegroundPermissionsAsync();

      status = permission.status;

    }


    if (status !== 'granted') {

      throw new Error(
        'Location permission denied'
      );

    }


    activeEmergencyId =
      emergencyId;

    bindEmergencyEndedCleanup();

    console.log(
      `📍 Starting independent GPS tracking for Emergency ${emergencyId}`
    );


    locationSubscription =
      await Location.watchPositionAsync(

        {
          accuracy:
            Location.Accuracy.High,

          timeInterval:
            1000,

          distanceInterval:
            0,
        },


        (location) => {

          const {
            latitude,
            longitude
          } = location.coords;


          console.log(
            '📍 GPS update:',
            latitude,
            longitude
          );


          sendLocation({

            emergencyId:
              activeEmergencyId,

            latitude,

            longitude,

          });


          console.log(
            '📡 SOS location sent'
          );

        }

      );


    console.log(
      `✅ Independent GPS tracking active for Emergency ${emergencyId}`
    );


  } catch (error) {

    activeEmergencyId = null;

    console.error(
      '❌ Location tracking error:',
      error.message
    );

    throw error;
  }

};


// =========================================================
// STOP EMERGENCY LOCATION TRACKING
// =========================================================

export const stopEmergencyLocationTracking = () => {

  if (locationSubscription) {

    locationSubscription.remove();

    locationSubscription = null;

  }

  if (unsubscribeEmergencyEnded) {
    unsubscribeEmergencyEnded();
    unsubscribeEmergencyEnded = null;
  }

  if (activeEmergencyId) {

    console.log(
      `🛑 GPS tracking stopped for Emergency ${activeEmergencyId}`
    );

  }


  activeEmergencyId = null;

};

// Connects socket, joins emergency room, optionally sends an initial fix,
// and starts live GPS watching idempotently for both foreground & background SOS.
export const ensureLiveTrackingForEmergency = async (
  emergencyId,
  initialCoords = null,
) => {
  if (!emergencyId) return false;
  if (locationSubscription && Number(activeEmergencyId) === Number(emergencyId)) {
    return true;
  }

  await connectSocket();
  await joinEmergency(emergencyId);

  if (
    initialCoords &&
    Number.isFinite(Number(initialCoords.latitude)) &&
    Number.isFinite(Number(initialCoords.longitude))
  ) {
    sendLocation({
      emergencyId,
      latitude: Number(initialCoords.latitude),
      longitude: Number(initialCoords.longitude),
      ...(initialCoords.accuracy != null
        ? { accuracy: Number(initialCoords.accuracy) }
        : {}),
    });
  }

  await startEmergencyLocationTracking(emergencyId);
  return true;
};


// =========================================================
// GET ACTIVE EMERGENCY ID
// =========================================================

export const getActiveEmergencyId = () => {
  return activeEmergencyId;
};
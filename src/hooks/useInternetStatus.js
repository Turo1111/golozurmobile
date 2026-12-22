import io from 'socket.io-client';
import { useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { isDevOffline, subscribeDevOffline } from '../utils/devOffline';

const DB_HOST = Constants.expoConfig?.extra?.DB_HOST;

const useInternetStatus = () => {
  const [socketConnected, setSocketConnected] = useState(true);
  const [devOffline, setDevOfflineState] = useState(isDevOffline());

  useEffect(() => subscribeDevOffline(setDevOfflineState), []);

  useEffect(() => {
    const socket = io(DB_HOST, { transports: ['websocket'] });

    socket.on('connect', () => {
      setSocketConnected(true);
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    // If the component mounts while the server is already unreachable, the socket never
    // connects and 'disconnect' never fires; 'connect_error' marks the screen offline.
    socket.on('connect_error', () => {
      setSocketConnected(false);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Dev-only simulated offline overrides the real socket state.
  return devOffline ? false : socketConnected;
};

export default useInternetStatus;

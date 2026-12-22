import React from 'react';
import { StyleSheet, View } from 'react-native';
import ScreenHeader from '../components/ScreenHeader';
import DeliveryForm from '../components/DeliveryForm';

// CCA-MOB-01: delivery and collection as a full screen, opened from the sale detail.
// The form itself lives in components/DeliveryForm so the post-sale modal can show the
// exact same flow without navigating.

const COLOR = {
  background: '#f5f7fa'
};

export default function RegisterDelivery({ navigation, route }) {
  const saleId = route?.params?.id;

  return (
    <View style={styles.container}>
      <ScreenHeader title="Registrar entrega" onBack={() => navigation.goBack()} />
      <DeliveryForm saleId={saleId} onClose={() => navigation.goBack()} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLOR.background }
});

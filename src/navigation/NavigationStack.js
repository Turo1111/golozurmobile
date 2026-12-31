import React from 'react'
import Login from '../screens/Login';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Home from '../screens/Home';
import Product from '../screens/Product';
import DetailsProduct from '../screens/DetailsProduct';
import NewProduct from '../screens/NewProduct';
import EditProduct from '../screens/EditProduct';
import Sale from '../screens/Sale';
import DetailsSale from '../screens/DetailsSale';
import NewSale from '../screens/NewSale';
import EditSale from '../screens/EditSale';
import Users from '../screens/Users';
import NewUser from '../screens/NewUser';
import Roles from '../screens/Roles';
import NewRole from '../screens/NewRole';
import DetailsRole from '../screens/DetailsRole';
import EditRole from '../screens/EditRole';
import EditUser from '../screens/EditUser';
import Client from '../screens/Client';
import NewClient from '../screens/NewClient';
import EditClient from '../screens/EditClient';
import ViewClient from '../screens/ViewClient';
import InfoStorage from '../screens/InfoStorage';
import ProductStats from '../screens/ProductStats';
import SalesStats from '../screens/SalesStats';
import StatsHome from '../screens/StatsHome';
import UserStats from '../screens/UserStats';
import UserStatsDetails from '../screens/UserStatsDetails';
import Settings from '../screens/Settings';
import RegisterDelivery from '../screens/RegisterDelivery';
import CurrentAccounts from '../screens/CurrentAccounts';
import CurrentAccountDetail from '../screens/CurrentAccountDetail';
import RegisterPayment from '../screens/RegisterPayment';
import PendingSales from '../screens/PendingSales';
import WhatsappHome from '../screens/WhatsappHome';
import WhatsappServiceConfig from '../screens/WhatsappServiceConfig';
import WhatsappGroupForm from '../screens/WhatsappGroupForm';
import WhatsappGroupClients from '../screens/WhatsappGroupClients';
import ImportOrderScreen from '../screens/ImportOrderScreen';
import InputShowcase from '../screens/InputShowcase';

const Stack = createNativeStackNavigator();

export default function NavigationStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name='Login' component={Login} options={{ headerShown: false }} />
      <Stack.Screen name='Home' component={Home} options={{ headerShown: false }} />
      <Stack.Screen name='Product' component={Product} options={{ headerShown: false }} />
      <Stack.Screen name='Sale' component={Sale} options={{ headerShown: false }} />
      <Stack.Screen name='NewSale' component={NewSale} options={{ headerShown: false }} />
      <Stack.Screen name='ImportOrder' component={ImportOrderScreen} options={{ headerShown: false }} />
      <Stack.Screen name='EditSale' component={EditSale} options={{ headerShown: false }} />
      <Stack.Screen name='NewProduct' component={NewProduct} options={{ headerShown: false }} />
      <Stack.Screen name='EditProduct' component={EditProduct} options={{ headerShown: false }} />
      <Stack.Screen name='DetailsProduct' component={DetailsProduct} options={{ headerShown: false }} />
      <Stack.Screen name='DetailsSale' component={DetailsSale} options={{ headerShown: false }} />
      <Stack.Screen name='RegisterDelivery' component={RegisterDelivery} options={{ headerShown: false }} />
      <Stack.Screen name='CurrentAccounts' component={CurrentAccounts} options={{ headerShown: false }} />
      <Stack.Screen name='CurrentAccountDetail' component={CurrentAccountDetail} options={{ headerShown: false }} />
      <Stack.Screen name='RegisterPayment' component={RegisterPayment} options={{ headerShown: false }} />
      <Stack.Screen name='PendingSales' component={PendingSales} options={{ headerShown: false }} />
      <Stack.Screen name='Users' component={Users} options={{ headerShown: false }} />
      <Stack.Screen name='NewUser' component={NewUser} options={{ headerShown: false }} />
      <Stack.Screen name='Roles' component={Roles} options={{ headerShown: false }} />
      <Stack.Screen name='NewRole' component={NewRole} options={{ headerShown: false }} />
      {/* <Stack.Screen name='DetailsRole' component={DetailsRole} options={({ route }) => ({ title: route.params.name })} /> */}
      <Stack.Screen name='EditRole' component={EditRole} options={{ headerShown: false }} />
      <Stack.Screen name='EditUser' component={EditUser} options={{ headerShown: false }} />
      <Stack.Screen name='Client' component={Client} options={{ headerShown: false }} />
      <Stack.Screen name='NewClient' component={NewClient} options={{ headerShown: false }} />
      <Stack.Screen name='EditClient' component={EditClient} options={{ headerShown: false }} />
      <Stack.Screen name='ViewClient' component={ViewClient} options={{ headerShown: false }} />
      {/* TODO: Restaurar el guard de read_sale_stats cuando esté listo el rollout backend-driven. */}
      <Stack.Screen name='Statistics' component={StatsHome} options={{ headerShown: false }} />
      <Stack.Screen name='UserStats' component={UserStats} options={{ headerShown: false }} />
      <Stack.Screen name='UserStatsDetails' component={UserStatsDetails} options={{ headerShown: false }} />
      <Stack.Screen name='SalesStats' component={SalesStats} options={{ headerShown: false }} />
      <Stack.Screen name='ProductStats' component={ProductStats} options={{ headerShown: false }} />
      <Stack.Screen name='InfoStorage' component={InfoStorage} options={{ headerShown: false }} />
      <Stack.Screen name='Settings' component={Settings} options={{ headerShown: false }} />
      <Stack.Screen name='InputShowcase' component={InputShowcase} options={{ headerShown: false }} />
      <Stack.Screen name='WhatsappHome' component={WhatsappHome} options={{ headerShown: false }} />
      <Stack.Screen name='WhatsappServiceConfig' component={WhatsappServiceConfig} options={{ headerShown: false }} />
      <Stack.Screen name='WhatsappGroupForm' component={WhatsappGroupForm} options={{ headerShown: false }} />
      <Stack.Screen name='WhatsappGroupClients' component={WhatsappGroupClients} options={{ headerShown: false }} />
    </Stack.Navigator>
  )
}

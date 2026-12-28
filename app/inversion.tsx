import { Redirect } from 'expo-router';

/** Ruta antigua: Inversión vive ahora en Patrimonio. */
export default function InversionRedirect() {
  return <Redirect href={{ pathname: '/patrimonio', params: { vista: 'inversion' } }} />;
}

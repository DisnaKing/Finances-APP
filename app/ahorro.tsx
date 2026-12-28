import { Redirect } from 'expo-router';

/** Ruta antigua: Ahorro vive ahora en Patrimonio. */
export default function AhorroRedirect() {
  return <Redirect href={{ pathname: '/patrimonio', params: { vista: 'ahorro' } }} />;
}

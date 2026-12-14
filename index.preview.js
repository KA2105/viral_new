/** Local-only preview entry. The production index.js never enables this mode. */
global.__VIRAL_PREVIEW__ = true;
const React = require('react');
const {AppRegistry, View, Text, ActivityIndicator, StatusBar} = require('react-native');
const AsyncStorage = require('@react-native-async-storage/async-storage').default;
const {name} = require('./app.json');

function PreviewBootstrap() {
  const [ready, setReady] = React.useState(false);
  const [error, setError] = React.useState('');
  React.useEffect(() => {
    (async () => {
      await AsyncStorage.multiSet([
        ['viral.ageGate.passed', '1'], ['viral.ageGate.birthISO', '1976-01-01'],
        ['onboarding_v2', JSON.stringify({seen: true})], ['viral.forceAuthAfterLogout', ''],
      ]);
      const {useAuth} = require('./src/store/useAuth');
      await useAuth.getState().hydrate();
      if (!useAuth.getState().sessionActive) {
        for (const identifier of ['free@viral.test', 'pro@viral.test', 'admin@viral.test']) {
          const result = await useAuth.getState().login({identifier, password: 'ViralTest1234!'});
          if (!result.ok) throw new Error('Yerel test sunucusuna giriş yapılamadı. USB bağlantısını kontrol et.');
        }
      }
      setReady(true);
    })().catch(e => setError(String(e.message || e)));
  }, []);
  if (!ready) return <View style={{flex: 1, backgroundColor: '#10121a', alignItems: 'center', justifyContent: 'center', padding: 24}}>
    <Text style={{color: '#fff', fontWeight: '700', marginBottom: 18}}>VIRAL TEST · YEREL VERİLER</Text>
    {error ? <Text style={{color: '#ffb0b0'}}>{error}</Text> : <ActivityIndicator color="#E50914" />}
  </View>;
  const App = require('./App').default;
  return <View style={{flex: 1, backgroundColor: '#10121a'}}>
    <Text style={{paddingTop: StatusBar.currentHeight || 0, paddingBottom: 5, color: '#ffd76b', textAlign: 'center', fontSize: 11}}>VIRAL TEST · YEREL VERİLER · GERÇEK SATIN ALMA YOK</Text>
    <App />
  </View>;
}
AppRegistry.registerComponent(name, () => PreviewBootstrap);

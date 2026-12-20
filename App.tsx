import React, { useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { Audio } from 'expo-av';
import { useFonts } from 'expo-font';
import { Rabbit } from './src/rabbit';
import DictionaryScreen from './src/DictionaryScreen';
import SuggestionScreen from './src/SuggestionScreen';
import AdminScreen from './src/AdminScreen';

const TTS_URL = 'https://bacon-corny-panorama.ngrok-free.dev/tts';

const bytesToBase64 = (bytes: Uint8Array) => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const hasB = i + 1 < bytes.length;
    const hasC = i + 2 < bytes.length;
    const b = hasB ? bytes[i + 1] : 0;
    const c = hasC ? bytes[i + 2] : 0;
    result += chars[a >> 2] + chars[((a & 3) << 4) | (b >> 4)] + (hasB ? chars[((b & 15) << 2) | (c >> 6)] : '=') + (hasC ? chars[c & 63] : '=');
  }
  return result;
};

const COLORS = { bg:'#0B1020', panel:'#141C31', panel2:'#10182B', line:'#283550', text:'#F4F7FF', muted:'#91A0BA', teal:'#5EEAD4', violet:'#A78BFA', danger:'#FB7185' };

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ MonLegacy: require('./assets/fonts/Mon.ttf'), Pyidaungsu: require('./assets/fonts/pyidaungsu.ttf') });
  const [unicode, setUnicode] = useState('');
  const [mon, setMon] = useState('');
  const [active, setActive] = useState<'unicode'|'mon'>('unicode');
  const [copied, setCopied] = useState('');
  const [speaking, setSpeaking] = useState('');
  const soundRef = useRef<Audio.Sound | null>(null);
  const [tab, setTab] = useState<'converter' | 'dictionary' | 'suggest' | 'admin'>('converter');
  const { width } = useWindowDimensions();
  const wide = width >= 720;
  const count = useMemo(() => (active === 'unicode' ? unicode : mon).length, [active, unicode, mon]);
  if (!fontsLoaded && !fontError) return <View style={styles.root}><StatusBar style="light" /><Text style={{color:COLORS.text,textAlign:'center',marginTop:80}}>Loading Mon fonts…</Text></View>;

  const changeUnicode = (value: string) => {
    setUnicode(value);
    setMon(value ? Rabbit.uni2zg(value) : '');
    setActive('unicode');
  };
  const changeMon = (value: string) => {
    setMon(value);
    setUnicode(value ? Rabbit.zg2uni(value) : '');
    setActive('mon');
  };
  const clear = () => { setUnicode(''); setMon(''); setCopied(''); Keyboard.dismiss(); };
  const copy = async (value: string, label: string) => {
    if (!value) { Alert.alert('Nothing to copy', 'Enter some text first.'); return; }
    await Clipboard.setStringAsync(value);
    setCopied(label);
    setTimeout(() => setCopied(''), 1600);
  };

  const speak = async (value: string, label: string) => {
    if (!value.trim()) { Alert.alert('Nothing to speak', 'Enter some Mon text first.'); return; }
    try {
      setSpeaking(label);
      if (soundRef.current) { await soundRef.current.unloadAsync(); soundRef.current = null; }
      const response = await fetch(TTS_URL, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({text:value}), });
      if (!response.ok) throw new Error((await response.text()).slice(0,300) || 'Speech server returned an error.');
      const blob = await response.blob();
      if (Platform.OS === 'web') {
        const audioUrl = URL.createObjectURL(blob);
        const audio = new window.Audio(audioUrl);
        audio.onended = () => { URL.revokeObjectURL(audioUrl); setSpeaking(''); };
        audio.onerror = () => { URL.revokeObjectURL(audioUrl); setSpeaking(''); Alert.alert('Playback error', 'Could not play the generated audio.'); };
        await audio.play();
      } else {
        const reader = new FileReader();
        const uri = await new Promise<string>((resolve, reject) => {
          reader.onloadend = () => {
            if (typeof reader.result === 'string') resolve(reader.result);
            else reject(new Error('Could not read generated audio.'));
          };
          reader.onerror = () => reject(new Error('Could not read generated audio.'));
          reader.readAsDataURL(blob);
        });
        const created = await Audio.Sound.createAsync({ uri }, { shouldPlay:true });
        soundRef.current = created.sound;
        created.sound.setOnPlaybackStatusUpdate(status => {
          if (status.isLoaded && status.didJustFinish) { created.sound.unloadAsync(); soundRef.current = null; setSpeaking(''); }
        });
      }
    } catch (error) {
      setSpeaking('');
      Alert.alert('Mon speech unavailable', error instanceof Error ? error.message : 'Check that your Colab and ngrok server are running.');
    }
  };

  const editor = (title: string, subtitle: string, value: string, onChange: (v:string)=>void, type:'unicode'|'mon') => (
    <View style={styles.editor}>
      <View style={styles.editorHead}>
        <View style={[styles.dot,{backgroundColor:type==='unicode'?COLORS.teal:COLORS.violet}]} />
        <View style={{flex:1}}>
          <Text style={styles.editorTitle}>{title}</Text>
          <Text style={styles.editorSub}>{subtitle}</Text>
        </View>
        <Text style={styles.counter}>{value.length} chars</Text>
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline
        textAlignVertical="top"
        placeholder={type==='unicode'?'Type or paste Unicode text here…':'Type or paste Mon legacy text here…'}
        placeholderTextColor="#66748E"
        style={[styles.input, { minHeight: wide ? 300 : 190, ...(fontsLoaded ? {fontFamily: type === 'unicode' ? 'Pyidaungsu' : 'MonLegacy'} : {}) }]}
        accessibilityLabel={title + ' text'}
        autoCorrect={false}
        spellCheck={false}
      />
      <View style={styles.editorFoot}>
        <Text style={styles.hint}>{type==='unicode'?'Unicode':'Mon legacy'} · Live conversion</Text>
        <View style={{flexDirection:'row',gap:7}}>
          <TouchableOpacity onPress={()=>speak(value,title)} style={styles.copyBtn} accessibilityRole="button" disabled={speaking===title}>
            <Text style={styles.copyText}>{speaking===title?'◌ Speaking…':'🔊 Speak'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={()=>copy(value,title)} style={styles.copyBtn} accessibilityRole="button">
            <Text style={styles.copyText}>{copied===title?'✓ Copied':'Copy text'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={styles.topbar}>
          <View style={styles.brandMark}><Text style={[styles.brandGlyph, !fontsLoaded && {fontFamily:undefined}]}>မ</Text></View>
          <View style={{flex:1}}>
            <Text style={styles.brandName}>Mon Unicode</Text>
            <Text style={styles.brandCaption}>TEXT CONVERTER</Text>
          </View>
          <View style={styles.offline}><View style={styles.onlineDot}/><Text style={styles.offlineText}>ON DEVICE</Text></View>
        </View>
        {fontError ? <View style={styles.fontWarning}><Text style={styles.fontWarningText}>Custom Mon fonts could not load. The converter is open, but some characters may not display correctly yet.\n\nFont error: {String(fontError)}</Text></View> : null}

        <View style={styles.navTabs}>
          <TouchableOpacity onPress={() => setTab('converter')} style={[styles.navTab, tab === 'converter' && styles.navTabActive]}><Text style={[styles.navTabText, tab === 'converter' && styles.navTabTextActive]}>Converter</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setTab('dictionary')} style={[styles.navTab, tab === 'dictionary' && styles.navTabActive]}><Text style={[styles.navTabText, tab === 'dictionary' && styles.navTabTextActive]}>Dictionary</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setTab('suggest')} style={[styles.navTab, tab === 'suggest' && styles.navTabActive]}><Text style={[styles.navTabText, tab === 'suggest' && styles.navTabTextActive]}>Suggest</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setTab('admin')} style={[styles.navTab, tab === 'admin' && styles.navTabActive]}><Text style={[styles.navTabText, tab === 'admin' && styles.navTabTextActive]}>Admin</Text></TouchableOpacity>
        </View>
        <View style={{ display: tab === 'admin' ? 'flex' : 'none' }}><AdminScreen /></View>
        {tab !== 'admin' ? (tab === 'converter' ? (
          <>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>MON LANGUAGE TOOL</Text>
          <Text style={styles.heroTitle}>Every script,{"\n"}one simple space.</Text>
          <Text style={styles.heroBody}>Convert between Mon legacy encoding and Unicode instantly. Your text stays on this device.</Text>
          <View style={styles.pills}>
            <View style={styles.pill}><Text style={styles.pillText}>↔  Two-way conversion</Text></View>
            <View style={styles.pill}><Text style={styles.pillText}>◉  Offline ready</Text></View>
          </View>
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>CONVERTER</Text>
          <Text style={styles.sectionMeta}>{count} characters in active field</Text>
        </View>

        <View style={[styles.editors,{flexDirection:wide?'row':'column'}]}>
          {editor('Unicode','Modern Mon Unicode',unicode,changeUnicode,'unicode')}
          <View style={[styles.middleArrow,{transform:[{rotate:wide?'0deg':'90deg'}]}]}><Text style={styles.arrowText}>⇄</Text></View>
          {editor('Mon legacy','Traditional Mon encoding',mon,changeMon,'mon')}
        </View>

        <View style={styles.actions}>
          <TouchableOpacity onPress={clear} style={styles.clearBtn} accessibilityRole="button"><Text style={styles.clearText}>⌫  Clear all</Text></TouchableOpacity>
          <TouchableOpacity onPress={()=>copy(active==='unicode'?unicode:mon,active==='unicode'?'Unicode':'Mon legacy')} style={styles.primaryBtn} accessibilityRole="button"><Text style={styles.primaryText}>Copy active text  ↗</Text></TouchableOpacity>
        </View>

        <View style={styles.tip}>
          <Text style={styles.tipIcon}>✦</Text>
          <View style={{flex:1}}><Text style={styles.tipTitle}>A little tip</Text><Text style={styles.tipBody}>Start typing in either box. The other side updates automatically as you type.</Text></View>
        </View>
        <Text style={styles.footer}>MADE FOR THE MON COMMUNITY  ·  VERSION 1.0</Text>
          </>
        ) : tab === 'dictionary' ? <DictionaryScreen onSpeak={speak} /> : <SuggestionScreen />) : null}

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:{flex:1,backgroundColor:COLORS.bg},
  navTabs:{flexDirection:'row',gap:8,marginBottom:22,padding:5,borderRadius:14,backgroundColor:COLORS.panel2,borderWidth:1,borderColor:COLORS.line},
  navTab:{flex:1,alignItems:'center',paddingVertical:11,borderRadius:10},
  navTabActive:{backgroundColor:'#24334D'},
  navTabText:{color:COLORS.muted,fontSize:13,fontWeight:'800'},
  navTabTextActive:{color:COLORS.teal},
  page:{width:'100%',maxWidth:1120,alignSelf:'center',paddingHorizontal:20,paddingTop:Platform.OS==='web'?28:18,paddingBottom:44},
  topbar:{flexDirection:'row',alignItems:'center',gap:12,marginBottom:36},
  brandMark:{width:46,height:46,borderRadius:15,backgroundColor:'#1C3446',borderWidth:1,borderColor:'#315B66',alignItems:'center',justifyContent:'center'},
  brandGlyph:{fontFamily:'MonLegacy',fontSize:25,color:COLORS.teal,fontWeight:'700'},
  brandName:{color:COLORS.text,fontSize:17,fontWeight:'800',letterSpacing:0.2},
  brandCaption:{color:COLORS.muted,fontSize:9,fontWeight:'800',letterSpacing:2,marginTop:3},
  offline:{flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:11,paddingVertical:8,borderRadius:20,backgroundColor:'#132B2B'},
  onlineDot:{width:7,height:7,borderRadius:4,backgroundColor:COLORS.teal},
  offlineText:{color:COLORS.teal,fontSize:9,fontWeight:'800',letterSpacing:1},
  hero:{padding:24,borderRadius:24,backgroundColor:'#17243A',borderWidth:1,borderColor:'#2A3B58',marginBottom:30,overflow:'hidden'},
  eyebrow:{color:COLORS.teal,fontSize:10,fontWeight:'900',letterSpacing:2,marginBottom:12},
  heroTitle:{color:COLORS.text,fontSize:36,fontWeight:'900',lineHeight:43,letterSpacing:-1},
  heroBody:{color:'#A9B6CB',fontSize:14,lineHeight:22,marginTop:12,maxWidth:560},
  pills:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:20},
  pill:{backgroundColor:'#24334D',paddingHorizontal:11,paddingVertical:8,borderRadius:20},
  pillText:{color:'#D4DEEE',fontSize:11,fontWeight:'600'},
  sectionRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12},
  sectionTitle:{color:COLORS.muted,fontSize:10,fontWeight:'900',letterSpacing:2},
  sectionMeta:{color:'#74839D',fontSize:10},
  editors:{alignItems:'stretch',gap:12},
  editor:{flex:1,minWidth:0,backgroundColor:COLORS.panel,borderWidth:1,borderColor:COLORS.line,borderRadius:20,padding:16},
  editorHead:{flexDirection:'row',alignItems:'center',gap:10,marginBottom:14},
  dot:{width:9,height:9,borderRadius:5},
  editorTitle:{color:COLORS.text,fontSize:16,fontWeight:'800'},
  editorSub:{color:COLORS.muted,fontSize:11,marginTop:3},
  counter:{color:'#72819B',fontSize:10},
  input:{color:COLORS.text,fontSize:17,lineHeight:29,padding:14,borderRadius:13,backgroundColor:COLORS.panel2,borderWidth:1,borderColor:'#25324A',minHeight:190},
  editorFoot:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:12},
  hint:{color:'#73829A',fontSize:10},
  copyBtn:{paddingHorizontal:12,paddingVertical:8,borderRadius:10,backgroundColor:'#25334B'},
  copyText:{color:COLORS.teal,fontSize:11,fontWeight:'800'},
  middleArrow:{alignSelf:'center',width:36,height:36,borderRadius:18,backgroundColor:'#24334D',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#354664'},
  arrowText:{fontSize:22,color:COLORS.teal},
  actions:{flexDirection:'row',gap:10,marginTop:16},
  clearBtn:{flex:1,alignItems:'center',justifyContent:'center',padding:15,borderRadius:14,backgroundColor:'#19243A',borderWidth:1,borderColor:COLORS.line},
  clearText:{color:'#C1CCDE',fontSize:13,fontWeight:'700'},
  primaryBtn:{flex:1,alignItems:'center',justifyContent:'center',padding:15,borderRadius:14,backgroundColor:COLORS.teal},
  primaryText:{color:'#08221F',fontSize:13,fontWeight:'900'},
  tip:{flexDirection:'row',gap:12,alignItems:'flex-start',padding:16,marginTop:26,borderRadius:16,backgroundColor:'#161F34',borderWidth:1,borderColor:'#283650'},
  tipIcon:{fontSize:18,color:COLORS.violet},
  tipTitle:{color:COLORS.text,fontSize:12,fontWeight:'800',marginBottom:4},
  tipBody:{color:COLORS.muted,fontSize:11,lineHeight:18},
  fontWarning:{padding:12,marginBottom:18,borderRadius:12,backgroundColor:'#3A2530',borderWidth:1,borderColor:'#74404C'},
  fontWarningText:{color:'#FFD5DC',fontSize:12,lineHeight:18},
  footer:{color:'#5E6C85',fontSize:9,fontWeight:'800',letterSpacing:1.4,textAlign:'center',marginTop:28}
});

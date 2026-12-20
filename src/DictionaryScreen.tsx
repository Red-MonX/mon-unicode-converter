import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';

type Entry = { word: string; meaning: string };
type ApprovedSuggestion = {
  direction: 'mon_to_english' | 'english_to_mon';
  source_word: string;
  translation: string;
};

const COLORS = { bg:'#0B1020', panel:'#141C31', panel2:'#10182B', line:'#283550', text:'#F4F7FF', muted:'#91A0BA', teal:'#5EEAD4', violet:'#A78BFA' };

// TSV fields may be quoted and may contain tabs. This parser preserves those fields.
function parseTSV(source: string): Entry[] {
  const rows: Entry[] = [];
  let fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '"') {
      if (quoted && source[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === '\t' && !quoted) {
      fields.push(field); field = '';
    } else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      fields.push(field);
      if (fields.length >= 2 && fields[0].trim() && fields[1].trim()) {
        rows.push({ word: fields[0].trim(), meaning: fields.slice(1).join(' ').trim() });
      }
      fields = []; field = '';
    } else field += ch;
  }
  if (field || fields.length) {
    fields.push(field);
    if (fields.length >= 2 && fields[0].trim() && fields[1].trim()) rows.push({ word: fields[0].trim(), meaning: fields.slice(1).join(' ').trim() });
  }
  return rows;
}

async function loadDictionary(direction: 'mon' | 'english'): Promise<Entry[]> {
  const moduleId = direction === 'mon'
    ? require('../assets/dictionaries/mon2eng.tsv')
    : require('../assets/dictionaries/eng2mon.tsv');
  const asset = Asset.fromModule(moduleId);
  await asset.downloadAsync();
  if (Platform.OS === 'web') {
    const response = await fetch(asset.uri);
    if (!response.ok) throw new Error('Could not load dictionary file (' + response.status + ').');
    return parseTSV(await response.text());
  }
  const uri = asset.localUri || asset.uri;
  const text = await FileSystem.readAsStringAsync(uri);
  return parseTSV(text);
}

async function loadApprovedSuggestions(direction: 'mon' | 'english'): Promise<Entry[]> {
  const response = await fetch(
    SUPABASE_URL + '/rest/v1/word_suggestions?select=direction,source_word,translation&status=eq.approved&order=created_at.desc',
    { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } }
  );
  if (!response.ok) throw new Error('Could not load approved community words (' + response.status + ').');
  const suggestions: ApprovedSuggestion[] = await response.json();
  const wantedDirection = direction === 'mon' ? 'mon_to_english' : 'english_to_mon';
  return suggestions
    .filter(item => item.direction === wantedDirection && item.source_word?.trim() && item.translation?.trim())
    .map(item => ({ word: item.source_word.trim(), meaning: item.translation.trim() }));
}

function mergeEntries(base: Entry[], community: Entry[]): Entry[] {
  const seen = new Set(base.map(item => item.word.toLocaleLowerCase()));
  const additions = community.filter(item => {
    const key = item.word.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...base, ...additions];
}

export default function DictionaryScreen({ onSpeak }: { onSpeak: (text: string, label: string) => void }) {
  const [direction, setDirection] = useState<'mon' | 'english'>('mon');
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [communityError, setCommunityError] = useState('');
  useEffect(() => {
    let mounted = true;
    setLoading(true); setError(''); setCommunityError(''); setEntries([]);
    Promise.all([loadDictionary(direction), loadApprovedSuggestions(direction)])
      .then(([base, community]) => {
        if (mounted) setEntries(mergeEntries(base, community));
      })
      .catch(async err => {
        // Keep the bundled dictionary usable if the community lookup is temporarily unavailable.
        try {
          const base = await loadDictionary(direction);
          if (mounted) {
            setEntries(base);
            setCommunityError('Approved community words could not be loaded. ' + String(err?.message || err));
          }
        } catch (baseErr: any) {
          if (mounted) setError(String(baseErr?.message || baseErr));
        }
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [direction]);

  const results = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return [];
    const starts = entries.filter(item => item.word.toLocaleLowerCase().startsWith(term));
    const rest = entries.filter(item => !item.word.toLocaleLowerCase().startsWith(term) && item.word.toLocaleLowerCase().includes(term));
    return [...starts, ...rest].slice(0, 60);
  }, [entries, query]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.eyebrow}>MON LANGUAGE RESOURCE</Text>
      <Text style={styles.heading}>Dictionary</Text>
      <Text style={styles.intro}>Search the modern Mon dictionary in either direction.</Text>
      <View style={styles.switcher}>
        <TouchableOpacity onPress={() => { setDirection('mon'); setQuery(''); }} style={[styles.switch, direction === 'mon' && styles.switchActive]}>
          <Text style={[styles.switchText, direction === 'mon' && styles.switchTextActive]}>Mon → English</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { setDirection('english'); setQuery(''); }} style={[styles.switch, direction === 'english' && styles.switchActive]}>
          <Text style={[styles.switchText, direction === 'english' && styles.switchActive && styles.switchTextActive]}>English → Mon</Text>
        </TouchableOpacity>
      </View>
      <TextInput
        value={query} onChangeText={setQuery}
        placeholder={direction === 'mon' ? 'Search a Mon word…' : 'Search an English word…'}
        placeholderTextColor="#66748E" autoCorrect={false} autoCapitalize="none"
        style={styles.search}
        accessibilityLabel="Dictionary search"
      />
      <Text style={styles.status}>{loading ? 'Loading dictionary…' : error ? 'Could not load dictionary' : query.trim() ? results.length + ' result(s) shown' : entries.length.toLocaleString() + ' entries · Enter a word to search'}</Text>
      {loading ? <View style={styles.center}><ActivityIndicator color={COLORS.teal} /><Text style={styles.status}>Preparing dictionary…</Text></View> : null}
      {error ? <View style={styles.error}><Text style={styles.errorText}>{error}</Text><Text style={styles.errorHint}>Check that both dictionary TSV files are included in the app build.</Text></View> : null}
      {communityError ? <Text style={styles.communityError}>{communityError}</Text> : null}
      {!loading && !error && query.trim() && results.length === 0 ? <Text style={styles.empty}>No matching words found.</Text> : null}
      {!loading && !error && !query.trim() ? <Text style={styles.empty}>Type in the search box to find a word and its meaning.</Text> : null}
      {!loading && !error && results.length > 0 ? (
        <ScrollView style={styles.results} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {results.map((item, index) => (
            <View key={item.word + '-' + index} style={styles.result}>
              <View style={styles.wordRow}>
                <Text style={[styles.word, { flex: 1 }, direction === 'english' && { fontFamily: 'MonLegacy' }]}>{item.word}</Text>
                <TouchableOpacity onPress={() => onSpeak(direction === 'mon' ? item.word : item.meaning, 'Dictionary: ' + item.word)} style={styles.speakBtn} accessibilityRole="button" accessibilityLabel={'Speak Mon pronunciation for ' + item.word}>
                  <Text style={styles.speakText}>🔊 Speak</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.meaning}>{item.meaning}</Text>
            </View>
          ))}
          {results.length === 60 ? <Text style={styles.limit}>Showing the first 60 matches. Refine your search for more specific results.</Text> : null}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:{backgroundColor:COLORS.panel,borderWidth:1,borderColor:COLORS.line,borderRadius:20,padding:18,minHeight:430},
  eyebrow:{color:COLORS.teal,fontSize:10,fontWeight:'900',letterSpacing:2,marginBottom:8},
  heading:{color:COLORS.text,fontSize:30,fontWeight:'900'},
  intro:{color:COLORS.muted,fontSize:13,marginTop:7,marginBottom:18},
  switcher:{flexDirection:'row',gap:8,marginBottom:14},
  switch:{flex:1,alignItems:'center',paddingVertical:12,paddingHorizontal:8,borderRadius:12,backgroundColor:COLORS.panel2,borderWidth:1,borderColor:COLORS.line},
  switchActive:{backgroundColor:'#1D3A3C',borderColor:'#397A76'},
  switchText:{color:COLORS.muted,fontSize:12,fontWeight:'700'},
  switchTextActive:{color:COLORS.teal},
  search:{backgroundColor:COLORS.panel2,borderWidth:1,borderColor:'#354664',borderRadius:13,padding:14,color:COLORS.text,fontSize:17,minHeight:52},
  status:{color:COLORS.muted,fontSize:11,marginTop:12,marginBottom:8},
  center:{alignItems:'center',padding:28,gap:10},
  error:{padding:14,borderRadius:12,backgroundColor:'#3A2530',marginTop:8},
  errorText:{color:'#FFD5DC',fontSize:13},
  errorHint:{color:'#E6AAB4',fontSize:11,marginTop:7},
  communityError:{color:'#FBBF24',fontSize:11,lineHeight:17,marginTop:8},
  empty:{color:'#7E8CA5',fontSize:13,paddingVertical:22,textAlign:'center'},
  results:{maxHeight:520,marginTop:6},
  result:{paddingVertical:14,borderBottomWidth:1,borderBottomColor:COLORS.line},
  wordRow:{flexDirection:'row',alignItems:'center',gap:10,marginBottom:6},
  speakBtn:{paddingHorizontal:11,paddingVertical:7,borderRadius:9,backgroundColor:'#25334B'},
  speakText:{color:COLORS.teal,fontSize:11,fontWeight:'800'},
  word:{color:COLORS.teal,fontSize:19,fontWeight:'800',marginBottom:0},
  meaning:{color:COLORS.text,fontSize:14,lineHeight:22},
  limit:{color:COLORS.muted,fontSize:11,textAlign:'center',padding:14}
});

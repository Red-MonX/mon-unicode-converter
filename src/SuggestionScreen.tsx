import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';

const COLORS = { panel:'#141C31', panel2:'#10182B', line:'#283550', text:'#F4F7FF', muted:'#91A0BA', teal:'#5EEAD4', violet:'#A78BFA' };

export default function SuggestionScreen() {
  const [direction, setDirection] = useState<'mon_to_english' | 'english_to_mon'>('mon_to_english');
  const [word, setWord] = useState('');
  const [translation, setTranslation] = useState('');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState(false);

  const submit = async () => {
    const sourceWord = word.trim();
    const translated = translation.trim();
    if (!sourceWord || !translated) {
      Alert.alert('Missing information', 'Please enter both the word and its translation.');
      return;
    }
    if (sending) return;
    setSending(true);
    setMessage('');
    setMessageError(false);
    try {
      const response = await fetch(SUPABASE_URL + '/rest/v1/word_suggestions', {
        method: 'POST',
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({
          direction,
          source_word: sourceWord,
          translation: translated,
          notes: notes.trim() || null,
          status: 'pending'
        })
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(detail || 'Request failed (' + response.status + ').');
      }
      setWord('');
      setTranslation('');
      setNotes('');
      setMessage('Suggestion received! Thank you. Your word has been sent for admin review.');
      setMessageError(false);
    } catch (error: any) {
      setMessage('Could not submit: ' + (error?.message || 'Please check your internet connection and try again.'));
      setMessageError(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.eyebrow}>HELP GROW THE MON DICTIONARY</Text>
      <Text style={styles.heading}>Suggest a word</Text>
      <Text style={styles.intro}>Contribute a word or translation. Every suggestion is reviewed before it can be added to the dictionary.</Text>
      <Text style={styles.label}>Choose the direction</Text>
      <View style={styles.switcher}>
        <TouchableOpacity accessibilityRole="button" onPress={() => setDirection('mon_to_english')} style={[styles.switch, direction === 'mon_to_english' && styles.switchActive]}>
          <Text style={[styles.switchText, direction === 'mon_to_english' && styles.switchTextActive]}>Mon → English</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={() => setDirection('english_to_mon')} style={[styles.switch, direction === 'english_to_mon' && styles.switchActive]}>
          <Text style={[styles.switchText, direction === 'english_to_mon' && styles.switchTextActive]}>English → Mon</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.label}>{direction === 'mon_to_english' ? 'Mon word' : 'English word'}</Text>
      <TextInput value={word} onChangeText={setWord} placeholder={direction === 'mon_to_english' ? 'Enter the Mon word…' : 'Enter the English word…'} placeholderTextColor="#66748E" style={[styles.input, direction === 'mon_to_english' && styles.monInput]} autoCorrect={false} />
      <Text style={styles.label}>{direction === 'mon_to_english' ? 'English meaning' : 'Mon translation'}</Text>
      <TextInput value={translation} onChangeText={setTranslation} placeholder={direction === 'mon_to_english' ? 'Enter the English meaning…' : 'Enter the Mon translation…'} placeholderTextColor="#66748E" style={[styles.input, direction === 'english_to_mon' && styles.monInput]} autoCorrect={false} />
      <Text style={styles.label}>Explanation or example (optional)</Text>
      <TextInput value={notes} onChangeText={setNotes} placeholder="Add context, pronunciation, or an example…" placeholderTextColor="#66748E" style={[styles.input, styles.notes]} multiline textAlignVertical="top" />
      {message ? <Text accessibilityRole="alert" style={[styles.message, messageError && styles.messageError]}>{message}</Text> : null}
      <TouchableOpacity accessibilityRole="button" disabled={sending} onPress={submit} style={[styles.submit, sending && styles.submitDisabled]}>
        {sending ? <ActivityIndicator color="#08221F" /> : <Text style={styles.submitText}>Submit suggestion  ↗</Text>}
      </TouchableOpacity>
      <Text style={styles.footnote}>No account needed. Your suggestion will be kept private while it is reviewed.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap:{backgroundColor:COLORS.panel,borderWidth:1,borderColor:COLORS.line,borderRadius:20,padding:18},
  eyebrow:{color:COLORS.teal,fontSize:10,fontWeight:'900',letterSpacing:2,marginBottom:8},
  heading:{color:COLORS.text,fontSize:30,fontWeight:'900'},
  intro:{color:COLORS.muted,fontSize:13,lineHeight:20,marginTop:7,marginBottom:20},
  label:{color:'#D7E0F0',fontSize:12,fontWeight:'800',marginBottom:8,marginTop:12},
  switcher:{flexDirection:'row',gap:8},
  switch:{flex:1,alignItems:'center',paddingVertical:12,paddingHorizontal:7,borderRadius:12,backgroundColor:COLORS.panel2,borderWidth:1,borderColor:COLORS.line},
  switchActive:{backgroundColor:'#1D3A3C',borderColor:'#397A76'},
  switchText:{color:COLORS.muted,fontSize:12,fontWeight:'700'},
  switchTextActive:{color:COLORS.teal},
  input:{backgroundColor:COLORS.panel2,borderWidth:1,borderColor:'#354664',borderRadius:13,padding:14,color:COLORS.text,fontSize:16,minHeight:50},
  monInput:{fontSize:18},
  notes:{minHeight:100},
  message:{color:COLORS.teal,fontSize:13,lineHeight:20,marginTop:16,padding:12,borderRadius:10,backgroundColor:'#12312F'},
  messageError:{color:'#FFD5DC',backgroundColor:'#3A2530'},
  submit:{alignItems:'center',justifyContent:'center',padding:15,borderRadius:14,backgroundColor:COLORS.teal,marginTop:20,minHeight:52},
  submitDisabled:{opacity:0.65},
  submitText:{color:'#08221F',fontSize:13,fontWeight:'900'},
  footnote:{color:COLORS.muted,fontSize:11,lineHeight:17,textAlign:'center',marginTop:13}
});

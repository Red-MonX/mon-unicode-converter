import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';

type Suggestion = {
  id: string;
  direction: 'mon_to_english' | 'english_to_mon';
  source_word: string;
  translation: string;
  notes: string | null;
  created_at: string;
};
type Edit = { source_word: string; translation: string; notes: string };

const C = { panel:'#141C31', panel2:'#10182B', line:'#283550', text:'#F4F7FF', muted:'#91A0BA', teal:'#5EEAD4', red:'#FB7185' };
const headers = (token: string) => ({
  apikey: SUPABASE_PUBLISHABLE_KEY,
  Authorization: 'Bearer ' + token,
  'Content-Type': 'application/json'
});
const editFor = (item: Suggestion): Edit => ({
  source_word: item.source_word, translation: item.translation, notes: item.notes || ''
});

export default function AdminScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [approved, setApproved] = useState<Suggestion[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Suggestion | null>(null);
  const [edits, setEdits] = useState<Record<string, Edit>>({});

  const load = useCallback(async (accessToken: string) => {
    const base = SUPABASE_URL + '/rest/v1/word_suggestions?select=id,direction,source_word,translation,notes,created_at&';
    const [pendingResponse, approvedResponse] = await Promise.all([
      fetch(base + 'status=eq.pending&order=created_at.desc', { headers: headers(accessToken) }),
      fetch(base + 'status=eq.approved&order=created_at.desc', { headers: headers(accessToken) })
    ]);
    if (!pendingResponse.ok) throw new Error(await pendingResponse.text() || 'Could not load pending suggestions.');
    if (!approvedResponse.ok) throw new Error(await approvedResponse.text() || 'Could not load approved words.');
    const pending: Suggestion[] = await pendingResponse.json();
    const accepted: Suggestion[] = await approvedResponse.json();
    setItems(pending);
    setApproved(accepted);
    setEdits(Object.fromEntries([...pending, ...accepted].map(item => [item.id, editFor(item)])));
  }, []);

  const signIn = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Missing details', 'Enter your admin email and password.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = await response.json();
      if (!response.ok || !data.access_token) throw new Error(data.msg || data.message || data.error_description || 'Sign-in failed.');
      await load(data.access_token);
      setToken(data.access_token);
      setPassword('');
    } catch (error: any) {
      Alert.alert('Admin sign-in failed', error?.message || 'Please check your details.');
    } finally {
      setBusy(false);
    }
  };

  const updateEdit = (id: string, field: keyof Edit, value: string) => {
    setEdits(current => ({ ...current, [id]: { ...current[id], [field]: value } }));
  };

  const review = async (item: Suggestion, status: 'approved' | 'rejected') => {
    const edit = edits[item.id] || editFor(item);
    if (status === 'approved' && (!edit.source_word.trim() || !edit.translation.trim())) {
      Alert.alert('Missing word', 'Both the word and translation are required before approval.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(SUPABASE_URL + '/rest/v1/word_suggestions?id=eq.' + encodeURIComponent(item.id), {
        method: 'PATCH',
        headers: { ...headers(token), Prefer: 'return=minimal' },
        body: JSON.stringify({ status, source_word: edit.source_word.trim(), translation: edit.translation.trim(), notes: edit.notes.trim() || null })
      });
      if (!response.ok) throw new Error(await response.text() || 'Could not save review.');
      await load(token);
      Alert.alert(status === 'approved' ? 'Approved' : 'Rejected', 'The suggestion has been updated.');
    } catch (error: any) {
      Alert.alert('Could not save', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const saveApproved = async (item: Suggestion) => {
    const edit = edits[item.id] || editFor(item);
    if (!edit.source_word.trim() || !edit.translation.trim()) {
      Alert.alert('Missing word', 'Both the word and translation are required.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(SUPABASE_URL + '/rest/v1/word_suggestions?id=eq.' + encodeURIComponent(item.id), {
        method: 'PATCH',
        headers: { ...headers(token), Prefer: 'return=minimal' },
        body: JSON.stringify({ source_word: edit.source_word.trim(), translation: edit.translation.trim(), notes: edit.notes.trim() || null })
      });
      if (!response.ok) throw new Error(await response.text() || 'Could not update approved word.');
      await load(token);
      Alert.alert('Saved', 'The approved dictionary word has been updated.');
    } catch (error: any) {
      Alert.alert('Update failed', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const deleteApproved = async (item: Suggestion) => {
    setBusy(true);
    try {
      const response = await fetch(SUPABASE_URL + '/rest/v1/word_suggestions?id=eq.' + encodeURIComponent(item.id), {
        method: 'DELETE',
        headers: { ...headers(token), Prefer: 'return=minimal' }
      });
      if (!response.ok) throw new Error(await response.text() || 'Could not delete word.');
      setApproved(current => current.filter(row => row.id !== item.id));
      setEdits(current => { const next = { ...current }; delete next[item.id]; return next; });
      setDeleteTarget(null);
    } catch (error: any) {
      Alert.alert('Delete failed', error?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const renderFields = (item: Suggestion, approvedItem = false) => {
    const edit = edits[item.id] || editFor(item);
    return <View key={item.id} style={s.card}>
      <Text style={s.direction}>{item.direction === 'mon_to_english' ? 'MON → ENGLISH' : 'ENGLISH → MON'}</Text>
      <Text style={s.label}>Word</Text>
      <TextInput value={edit.source_word} onChangeText={v => updateEdit(item.id, 'source_word', v)} style={s.input} />
      <Text style={s.label}>Translation</Text>
      <TextInput value={edit.translation} onChangeText={v => updateEdit(item.id, 'translation', v)} style={s.input} />
      <Text style={s.label}>Notes</Text>
      <TextInput value={edit.notes} onChangeText={v => updateEdit(item.id, 'notes', v)} style={[s.input, s.notes]} multiline />
      {approvedItem ? <View style={s.actions}>
        <TouchableOpacity disabled={busy} onPress={() => saveApproved(item)} style={s.approve}><Text style={s.approveText}>Save changes</Text></TouchableOpacity>
        <TouchableOpacity disabled={busy} onPress={() => setDeleteTarget(item)} style={s.reject}><Text style={s.rejectText}>Delete</Text></TouchableOpacity>
      </View> : <View style={s.actions}>
        <TouchableOpacity disabled={busy} onPress={() => review(item, 'rejected')} style={s.reject}><Text style={s.rejectText}>Reject</Text></TouchableOpacity>
        <TouchableOpacity disabled={busy} onPress={() => review(item, 'approved')} style={s.approve}><Text style={s.approveText}>Save & approve</Text></TouchableOpacity>
      </View>}
    </View>;
  };

  if (!token) {
    return <View style={s.wrap}>
      <Text style={s.eyebrow}>PRIVATE AREA</Text>
      <Text style={s.heading}>Admin sign in</Text>
      <Text style={s.intro}>Sign in with an account that has been added to the admins table.</Text>
      <Text style={s.label}>Email</Text>
      <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Admin email" placeholderTextColor="#66748E" style={s.input} />
      <Text style={s.label}>Password</Text>
      <TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="Password" placeholderTextColor="#66748E" style={s.input} />
      <TouchableOpacity disabled={busy} onPress={signIn} style={[s.primary, busy && s.disabled]}>
        {busy ? <ActivityIndicator color="#08221F" /> : <Text style={s.primaryText}>Sign in</Text>}
      </TouchableOpacity>
      <Text style={s.foot}>Only approved administrator accounts can view and review suggestions.</Text>
    </View>;
  }

  return <View style={s.wrap}>
    <View style={s.top}>
      <View style={{ flex: 1 }}>
        <Text style={s.eyebrow}>ADMIN REVIEW</Text>
        <Text style={s.heading}>Pending suggestions</Text>
        <Text style={s.intro}>{items.length} waiting for review</Text>
      </View>
      <TouchableOpacity onPress={() => { setToken(''); setItems([]); setApproved([]); }} style={s.signOut}><Text style={s.signOutText}>Sign out</Text></TouchableOpacity>
    </View>
    {busy ? <ActivityIndicator color={C.teal} style={{ marginVertical: 16 }} /> : null}
    {items.length === 0 ? <Text style={s.empty}>No pending suggestions right now.</Text> : items.map(item => renderFields(item))}
    {deleteTarget ? <View style={s.confirmBox}>
      <Text style={s.confirmTitle}>Delete “{deleteTarget.source_word}”?</Text>
      <Text style={s.confirmText}>This permanently removes this approved community word from the Dictionary.</Text>
      <View style={s.actions}>
        <TouchableOpacity disabled={busy} onPress={() => setDeleteTarget(null)} style={s.reject}><Text style={s.rejectText}>Cancel</Text></TouchableOpacity>
        <TouchableOpacity disabled={busy} onPress={() => deleteApproved(deleteTarget)} style={s.deleteConfirm}><Text style={s.deleteConfirmText}>{busy ? 'Deleting…' : 'Confirm delete'}</Text></TouchableOpacity>
      </View>
    </View> : null}
    <Text style={s.sectionTitle}>Approved words ({approved.length})</Text>
    {approved.length === 0 ? <Text style={s.empty}>No approved community words yet.</Text> : approved.map(item => renderFields(item, true))}
    <TouchableOpacity disabled={busy} onPress={() => load(token).catch(error => Alert.alert('Refresh failed', error.message))} style={s.refresh}><Text style={s.refreshText}>Refresh lists</Text></TouchableOpacity>
  </View>;
}

const s = StyleSheet.create({
  wrap:{backgroundColor:C.panel,borderWidth:1,borderColor:C.line,borderRadius:20,padding:18},
  top:{flexDirection:'row',alignItems:'flex-start',gap:12},
  eyebrow:{color:C.teal,fontSize:10,fontWeight:'900',letterSpacing:2,marginBottom:8},
  heading:{color:C.text,fontSize:27,fontWeight:'900'},
  intro:{color:C.muted,fontSize:13,lineHeight:20,marginTop:7,marginBottom:16},
  confirmBox:{marginTop:16,padding:14,borderRadius:13,borderWidth:1,borderColor:'#75404D',backgroundColor:'#2A1B29'},
  confirmTitle:{color:C.text,fontSize:15,fontWeight:'900'},
  confirmText:{color:C.muted,fontSize:12,lineHeight:18,marginTop:6},
  deleteConfirm:{flex:1,alignItems:'center',justifyContent:'center',padding:13,borderRadius:11,backgroundColor:C.red},
  deleteConfirmText:{color:'#250A12',fontSize:12,fontWeight:'900'},
  sectionTitle:{color:C.text,fontSize:20,fontWeight:'900',marginTop:24,marginBottom:4},
  label:{color:'#D7E0F0',fontSize:12,fontWeight:'800',marginBottom:7,marginTop:12},
  input:{backgroundColor:C.panel2,borderWidth:1,borderColor:'#354664',borderRadius:12,padding:13,color:C.text,fontSize:15,minHeight:48},
  notes:{minHeight:78},
  primary:{alignItems:'center',justifyContent:'center',padding:15,borderRadius:13,backgroundColor:C.teal,marginTop:20,minHeight:50},
  primaryText:{color:'#08221F',fontSize:13,fontWeight:'900'},
  disabled:{opacity:0.6},
  foot:{color:C.muted,fontSize:11,lineHeight:17,textAlign:'center',marginTop:14},
  signOut:{paddingHorizontal:12,paddingVertical:9,borderRadius:10,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},
  signOutText:{color:C.muted,fontSize:11,fontWeight:'800'},
  empty:{color:C.muted,fontSize:13,paddingVertical:16},
  card:{borderWidth:1,borderColor:C.line,borderRadius:15,padding:14,marginTop:14,backgroundColor:C.panel2},
  direction:{color:C.teal,fontSize:10,fontWeight:'900',letterSpacing:1.3},
  actions:{flexDirection:'row',gap:9,marginTop:16},
  reject:{flex:1,alignItems:'center',justifyContent:'center',padding:13,borderRadius:11,borderWidth:1,borderColor:'#75404D'},
  rejectText:{color:C.red,fontSize:12,fontWeight:'900'},
  approve:{flex:1,alignItems:'center',justifyContent:'center',padding:13,borderRadius:11,backgroundColor:C.teal},
  approveText:{color:'#08221F',fontSize:12,fontWeight:'900'},
  refresh:{alignItems:'center',padding:12,marginTop:10},
  refreshText:{color:C.teal,fontSize:12,fontWeight:'800'}
});

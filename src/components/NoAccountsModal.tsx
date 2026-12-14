import i18n from '../i18n';
import { useTranslation } from 'react-i18next';
// src/components/NoAccountsModal.tsx
import React from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { DeviceEventEmitter } from 'react-native';

export default function NoAccountsModal({ visible, onClose, onInfo }: { visible: boolean; onClose: () => void; onInfo: () => void }) {
  useTranslation();

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.box}>

          <Text style={styles.title}>{i18n.t('share.requireAccounts.title')}</Text>
          <Text style={styles.msg}>{i18n.t('share.requireAccounts.desc')}</Text>

          <TouchableOpacity
            style={styles.action}
            onPress={() => {
              onClose();
              DeviceEventEmitter.emit('viral_navigate', 'Profile');
            }}
          >
            <Text style={styles.actionText}>{i18n.t('share.requireAccounts.connectButton')}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>{i18n.t('common.cancel')}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.info} onPress={onInfo}>
            <Text style={styles.infoText}>ⓘ</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', backgroundColor: '#0007' },
  box: {
    margin: 30,
    backgroundColor: '#fff',
    padding: 25,
    borderRadius: 16,
  },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 10 },
  msg: { fontSize: 15, color: '#444', marginBottom: 20 },
  action: {
    backgroundColor: '#E50914',
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionText: { color: '#fff', fontWeight: '700' },
  cancel: { marginTop: 10 },
  cancelText: { textAlign: 'center', color: '#666' },
  info: { marginTop: 15, alignSelf: 'center' },
  infoText: { color: '#666', fontSize: 22 },
});

// 아래에서 올라오는 선택 목록. Android 의 Alert 는 버튼을 3개까지만 보여 주므로 메뉴·신고 사유는 이것을 쓴다.
import React from 'react';
import {Modal, Pressable, Text, TouchableOpacity, View} from 'react-native';
import {DANGER, INK, MUTED} from './crewStyles';

export type SheetAction = {label: string; destructive?: boolean; onPress: () => void};

type Props = {
  visible: boolean;
  title?: string;
  message?: string;
  actions: SheetAction[];
  onClose: () => void;
};

export const CrewActionSheet = ({visible, title, message, actions, onClose}: Props) => (
  <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <Pressable style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.35)'}} onPress={onClose} accessibilityLabel="닫기" />
    <View style={{backgroundColor: '#FFF', borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingBottom: 28}}>
      {!!title && (
        <Text style={{fontSize: 17, fontWeight: '800', color: INK, paddingHorizontal: 20, paddingTop: 18}}>{title}</Text>
      )}
      {!!message && <Text style={{fontSize: 14, color: MUTED, paddingHorizontal: 20, paddingTop: 6}}>{message}</Text>}
      <View style={{marginTop: 8}}>
        {actions.map(action => (
          <TouchableOpacity
            key={action.label}
            accessibilityRole="button"
            style={{paddingVertical: 15, paddingHorizontal: 20}}
            onPress={() => {
              onClose();
              action.onPress();
            }}>
            <Text style={{fontSize: 16, color: action.destructive ? DANGER : INK, fontWeight: '600'}}>{action.label}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity accessibilityRole="button" style={{paddingVertical: 15, paddingHorizontal: 20}} onPress={onClose}>
          <Text style={{fontSize: 16, color: MUTED, fontWeight: '600'}}>취소</Text>
        </TouchableOpacity>
      </View>
    </View>
  </Modal>
);

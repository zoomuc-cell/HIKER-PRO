import React from 'react';
import {Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {FEATURE_GUIDE} from '../utils/featureGuide';

type Props = {
  visible: boolean;
  onClose: () => void;
};

const FeatureGuideModal = ({visible, onClose}: Props) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.back}>
      <View style={styles.card}>
        <Text style={styles.title}>앱 기능 안내</Text>
        <Text style={styles.subtitle}>
          Feature guide. Every feature is listed here. There are no hidden menus, codes or gestures.
          Features marked Pro open after an in-app purchase in Profile &gt; 멤버십.
        </Text>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          {FEATURE_GUIDE.map(section => (
            <View key={section.tab} style={styles.section}>
              <View style={styles.sectionHead}>
                <Icon name={section.icon} size={20} color="#2E7D32" />
                <Text style={styles.sectionTitle}>{section.tab}</Text>
              </View>
              {section.items.map(item => (
                <View key={item.title} style={styles.item}>
                  <View style={styles.itemHead}>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    <Text style={[styles.tag, item.pro ? styles.tagPro : styles.tagFree]}>
                      {item.pro ? 'Pro' : '무료 Free'}
                    </Text>
                  </View>
                  <Text style={styles.itemEn}>{item.en}</Text>
                  <Text style={styles.itemWhere}>{item.where}</Text>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
        <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
          <Text style={styles.closeText}>닫기 Close</Text>
        </TouchableOpacity>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  back: {flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20},
  card: {backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, maxHeight: '90%'},
  title: {fontSize: 20, fontWeight: 'bold', color: '#1B5E20'},
  subtitle: {fontSize: 13, color: '#555', lineHeight: 19, marginTop: 6, marginBottom: 10},
  scroll: {flexGrow: 0},
  content: {paddingBottom: 8},
  section: {marginTop: 10},
  sectionHead: {flexDirection: 'row', alignItems: 'center', marginBottom: 6},
  sectionTitle: {fontSize: 16, fontWeight: '700', color: '#2E7D32', marginLeft: 6},
  item: {paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DDD'},
  itemHead: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  itemTitle: {fontSize: 15, fontWeight: '600', color: '#222', flex: 1},
  tag: {fontSize: 11, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, overflow: 'hidden'},
  tagFree: {backgroundColor: '#E8F5E9', color: '#2E7D32'},
  tagPro: {backgroundColor: '#FFF8E1', color: '#F57F17'},
  itemEn: {fontSize: 13, color: '#444', marginTop: 2},
  itemWhere: {fontSize: 12, color: '#777', marginTop: 2},
  closeBtn: {marginTop: 12, alignItems: 'center', paddingVertical: 10},
  closeText: {fontSize: 16, color: '#2E7D32', fontWeight: '700'},
});

export default FeatureGuideModal;

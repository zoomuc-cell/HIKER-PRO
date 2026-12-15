import React from 'react';
import {Text, TouchableOpacity, View} from 'react-native';
import {crewStyles as s} from './crewStyles';

type Props<T extends string> = {
  options: {value: T; label: string}[];
  value: T;
  onChange: (value: T) => void;
};

// 하나만 고르는 칩 목록
export function CrewChips<T extends string>({options, value, onChange}: Props<T>) {
  return (
    <View style={s.chips}>
      {options.map(option => {
        const on = option.value === value;
        return (
          <TouchableOpacity
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{selected: on}}
            style={[s.chip, on && s.chipOn]}
            onPress={() => onChange(option.value)}>
            <Text style={[s.chipText, on && s.chipTextOn]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

import { requireNativeView } from 'expo';
import * as React from 'react';

import { CapteursBordViewProps } from './CapteursBord.types';

const NativeView: React.ComponentType<CapteursBordViewProps> = requireNativeView('CapteursBord');

export default function CapteursBordView(props: CapteursBordViewProps) {
  return <NativeView {...props} />;
}

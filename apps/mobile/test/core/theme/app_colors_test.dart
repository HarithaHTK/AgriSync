import 'dart:math';

import 'package:agrisync/core/theme/app_colors.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

double contrast(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  return (max(la, lb) + 0.05) / (min(la, lb) + 0.05);
}

void main() {
  for (final (name, c) in [
    ('light', AppColors.light),
    ('dark', AppColors.dark),
  ]) {
    group(name, () {
      final textPairs = {
        'text on background': (c.text, c.background),
        'text on surface': (c.text, c.surface),
        'muted text on background': (c.textMuted, c.background),
        'muted text on surface': (c.textMuted, c.surface),
        'primary on background': (c.primary, c.background),
        'primary on surface': (c.primary, c.surface),
        'text on primary': (c.onPrimary, c.primary),
        'danger text on surface': (c.danger.text, c.surface),
        'danger text on background': (c.danger.text, c.background),
        for (final tone in StatusTone.values)
          '${tone.name} chip': (c.tone(tone).text, c.tone(tone).background),
      };
      textPairs.forEach((pair, colors) {
        test('$pair is readable', () {
          expect(contrast(colors.$1, colors.$2), greaterThanOrEqualTo(4.5));
        });
      });

      test('field edges are visible', () {
        expect(contrast(c.controlBorder, c.surface), greaterThanOrEqualTo(3));
        expect(
          contrast(c.controlBorder, c.background),
          greaterThanOrEqualTo(3),
        );
      });

      test('the selected tab icon is visible', () {
        expect(contrast(c.primary, c.primarySoft), greaterThanOrEqualTo(3));
      });
    });
  }
}

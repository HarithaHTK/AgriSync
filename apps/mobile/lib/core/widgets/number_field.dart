import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// A quantity or an amount of money, with its unit inside the field.
class NumberField extends StatelessWidget {
  /// Up to 3 decimals, as the API accepts. [unit] is "kg" or similar.
  const NumberField.quantity({
    required this.label,
    required this.controller,
    required this.unit,
    this.enabled = true,
    this.textInputAction = TextInputAction.next,
    super.key,
  }) : _decimals = 3;

  /// Up to 2 decimals. [unit] is "Rs. per kg" or similar.
  const NumberField.money({
    required this.label,
    required this.controller,
    required this.unit,
    this.enabled = true,
    this.textInputAction = TextInputAction.next,
    super.key,
  }) : _decimals = 2;

  final String label;
  final TextEditingController controller;
  final String unit;
  final bool enabled;
  final TextInputAction textInputAction;
  final int _decimals;

  @override
  Widget build(BuildContext context) {
    return LabeledField(
      label: label,
      child: TextField(
        controller: controller,
        enabled: enabled,
        keyboardType: const TextInputType.numberWithOptions(decimal: true),
        textInputAction: textInputAction,
        inputFormatters: [DecimalInputFormatter(decimals: _decimals)],
        decoration: InputDecoration(
          // Unlike suffixText, this stays visible while the field is empty.
          suffixIconConstraints: const BoxConstraints(),
          suffixIcon: Padding(
            padding: const EdgeInsetsDirectional.only(end: Space.lg),
            child: Center(
              widthFactor: 1,
              heightFactor: 1,
              child: Text(
                unit,
                style: AppText.body.copyWith(color: context.colors.textMuted),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Allows a positive decimal number. Some keyboards only offer a comma, so a
/// comma becomes a point.
class DecimalInputFormatter extends TextInputFormatter {
  DecimalInputFormatter({required int decimals})
    : _allowed = RegExp('^\\d*\\.?\\d{0,$decimals}\$');

  final RegExp _allowed;

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    final text = newValue.text.replaceAll(',', '.');
    return _allowed.hasMatch(text) ? newValue.copyWith(text: text) : oldValue;
  }
}

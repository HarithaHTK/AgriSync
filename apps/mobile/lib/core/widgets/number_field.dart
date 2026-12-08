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
    this.onChanged,
    super.key,
  }) : _decimals = 3,
       _signed = false,
       optional = false;

  /// Up to 2 decimals. [unit] is "Rs. per kg" or similar.
  const NumberField.money({
    required this.label,
    required this.controller,
    required this.unit,
    this.enabled = true,
    this.textInputAction = TextInputAction.next,
    this.onChanged,
    this.optional = false,
    super.key,
  }) : _decimals = 2,
       _signed = false;

  /// An optional measurement with 1 decimal, such as a temperature. [signed]
  /// allows it to be below zero.
  const NumberField.reading({
    required this.label,
    required this.controller,
    required this.unit,
    this._signed = false,
    this.enabled = true,
    this.textInputAction = TextInputAction.next,
    this.onChanged,
    super.key,
  }) : _decimals = 1,
       optional = true;

  final String label;
  final TextEditingController controller;
  final String unit;
  final bool enabled;
  final TextInputAction textInputAction;
  final ValueChanged<String>? onChanged;
  final bool optional;
  final int _decimals;
  final bool _signed;

  @override
  Widget build(BuildContext context) {
    return LabeledField(
      label: label,
      optional: optional,
      child: TextField(
        controller: controller,
        enabled: enabled,
        keyboardType: TextInputType.numberWithOptions(
          decimal: true,
          signed: _signed,
        ),
        textInputAction: textInputAction,
        onChanged: onChanged,
        inputFormatters: [
          DecimalInputFormatter(decimals: _decimals, signed: _signed),
        ],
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

/// Allows a decimal number, positive unless [DecimalInputFormatter.new] is
/// told it may be signed. Some keyboards only offer a comma, so a
/// comma becomes a point.
class DecimalInputFormatter extends TextInputFormatter {
  DecimalInputFormatter({required int decimals, bool signed = false})
    : _allowed = RegExp('^${signed ? '-?' : ''}\\d*\\.?\\d{0,$decimals}\$');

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

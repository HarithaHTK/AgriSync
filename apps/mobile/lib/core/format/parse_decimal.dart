/// The number typed into a `NumberField`, or null if there isn't one yet.
num? parseDecimal(String text) {
  final value = text.trim();
  // "80." is a number to the person typing it, but not to Dart.
  return num.tryParse(
    value.endsWith('.') ? value.substring(0, value.length - 1) : value,
  );
}

/// [value] as it would be typed, to fill a `NumberField`: "500", not "500.0".
String decimalText(num value) =>
    value == value.roundToDouble() ? '${value.round()}' : '$value';

/// A number as it would be typed into a field: no separators, no trailing ".0".
String typedNumber(num value) =>
    value == value.roundToDouble() ? '${value.round()}' : '$value';

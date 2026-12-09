import 'package:flutter/widgets.dart';

/// Gaps and padding.
abstract final class Space {
  static const double xs = 4;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 24;
  static const double xxl = 32;

  /// Distance from content to the edge of the screen.
  static const double screen = lg;
}

/// Corner radii.
abstract final class Corners {
  /// The colour marks in a chart's legend.
  static const mark = BorderRadius.all(Radius.circular(3));

  /// Status chips and other small shapes.
  static const chip = BorderRadius.all(Radius.circular(8));

  /// Buttons and fields.
  static const control = BorderRadius.all(Radius.circular(12));

  /// Cards and groups of rows.
  static const card = BorderRadius.all(Radius.circular(16));

  /// Bottom sheets.
  static const sheet = BorderRadius.vertical(top: Radius.circular(16));
}

abstract final class Sizes {
  /// Smallest height and width of anything that can be tapped.
  static const double touch = 48;

  static const double button = 52;
  static const double icon = 24;

  /// The one icon of an empty screen.
  static const double illustration = 48;

  /// A person's initials, beside a title and at the top of their profile.
  static const double avatar = 36;
  static const double avatarLarge = 88;
  static const double spinner = 20;
  static const double progressBar = 8;

  /// One of the dots shown while the AI works.
  static const double dot = 6;

  /// Height of a bar chart, without its legend.
  static const double chart = 200;

  /// Width and height of a doughnut chart.
  static const double doughnut = 152;

  /// The coloured square beside each name in a chart's legend.
  static const double legendMark = 12;

  /// The widest a bar in a chart gets.
  static const double barMax = 20;

  /// A weather icon, in the bar on Home and in its sheet.
  static const double weatherIcon = 28;

  /// Height of the map that places a location's pin.
  static const double map = 240;
}

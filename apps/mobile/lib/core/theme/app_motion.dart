import 'package:flutter/animation.dart';

/// Timing of small movements. Skip them when `MediaQuery.disableAnimationsOf`
/// is true.
abstract final class Motion {
  static const short = Duration(milliseconds: 200);
  static const curve = Curves.easeOutCubic;
}

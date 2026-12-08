import 'dart:async';
import 'dart:math';

import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:flutter/widgets.dart';

/// Says what the AI is doing, with three dots that fade in turn. They stay
/// still for people who turned animations off on their phone.
///
/// Only for AI, which takes many seconds. Elsewhere use `LoadingRows`.
class WorkingText extends StatefulWidget {
  const WorkingText(this.label, {super.key});

  final String label;

  @override
  State<WorkingText> createState() => _WorkingTextState();
}

class _WorkingTextState extends State<WorkingText>
    with SingleTickerProviderStateMixin {
  static const _dots = 3;

  late final _turn = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1200),
  );

  late final _fades = [
    for (var i = 0; i < _dots; i++)
      _turn.drive(Animatable<double>.fromCallback((turn) => _opacity(turn, i))),
  ];

  /// Up, down, then a rest, a third of the turn each. Every dot starts a sixth
  /// of a turn after the one before.
  static double _opacity(double turn, int dot) {
    final own = (turn - dot / 6) % 1;
    return 0.25 + 0.75 * max(0, 1 - (own * 3 - 1).abs());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _turn.stop();
    } else if (!_turn.isAnimating) {
      unawaited(_turn.repeat());
    }
  }

  @override
  void dispose() {
    _turn.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = context.colors.textMuted;
    final still = MediaQuery.disableAnimationsOf(context);
    final size = MediaQuery.textScalerOf(context).scale(Sizes.dot);
    final dot = DecoratedBox(
      decoration: BoxDecoration(color: color, shape: BoxShape.circle),
      child: SizedBox.square(dimension: size),
    );
    return Row(
      spacing: Space.sm,
      children: [
        Flexible(
          child: Text(widget.label, style: AppText.body.copyWith(color: color)),
        ),
        RepaintBoundary(
          child: Row(
            mainAxisSize: MainAxisSize.min,
            spacing: Space.xs,
            children: [
              for (final fade in _fades)
                if (still) dot else FadeTransition(opacity: fade, child: dot),
            ],
          ),
        ),
      ],
    );
  }
}

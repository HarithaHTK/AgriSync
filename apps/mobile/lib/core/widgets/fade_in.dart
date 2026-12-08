import 'package:agrisync/core/theme/app_motion.dart';
import 'package:flutter/widgets.dart';

/// Brings content in once, where placeholders were.
class FadeIn extends StatelessWidget {
  const FadeIn({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: 0, end: 1),
    duration: MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : Motion.short,
    curve: Motion.curve,
    builder: (context, value, child) => Opacity(opacity: value, child: child),
    child: child,
  );
}

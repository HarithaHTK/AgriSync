import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:flutter/widgets.dart';

/// Why a form couldn't be sent, at the top of the form. Shows nothing when
/// [messages] is empty.
class FormErrors extends StatelessWidget {
  const FormErrors({required this.messages, super.key});

  final List<String> messages;

  @override
  Widget build(BuildContext context) {
    if (messages.isEmpty) return const SizedBox.shrink();
    final colors = context.colors.danger;
    return Semantics(
      liveRegion: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: colors.background,
          borderRadius: Corners.control,
        ),
        child: Padding(
          padding: const EdgeInsets.all(Space.md),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: Space.xs,
            children: [
              for (final message in messages)
                Text(message, style: AppText.body.copyWith(color: colors.text)),
            ],
          ),
        ),
      ),
    );
  }
}

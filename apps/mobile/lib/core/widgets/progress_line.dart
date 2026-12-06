import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:material_ui/material_ui.dart';

/// How far along something is, in words and as a plain bar.
class ProgressLine extends StatelessWidget {
  const ProgressLine({required this.label, required this.value, super.key});

  /// "120 of 200 kg arranged".
  final String label;

  /// From 0 to 1.
  final double value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: Space.sm,
      children: [
        Text(label, style: AppText.body),
        // The label already says it.
        ExcludeSemantics(
          child: LinearProgressIndicator(
            value: value.clamp(0, 1),
            minHeight: Sizes.progressBar,
            borderRadius: Corners.control,
            color: context.colors.primary,
            backgroundColor: context.colors.border,
          ),
        ),
      ],
    );
  }
}

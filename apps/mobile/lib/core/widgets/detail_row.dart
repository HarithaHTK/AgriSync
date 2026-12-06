import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:flutter/widgets.dart';

/// A label and its value on a detail screen.
class DetailRow extends StatelessWidget {
  const DetailRow({required this.label, required this.value, super.key});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: Space.sm),
        // A long value moves below its label.
        child: Wrap(
          alignment: WrapAlignment.spaceBetween,
          spacing: Space.lg,
          children: [
            Text(
              label,
              style: AppText.body.copyWith(color: context.colors.textMuted),
            ),
            Text(value, style: AppText.body),
          ],
        ),
      ),
    );
  }
}

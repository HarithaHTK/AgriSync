import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/core/widgets/working_text.dart';
import 'package:material_ui/material_ui.dart';

/// One item in a list: a heading, the fact that matters most, up to two muted
/// lines and a status. The whole row opens the item, if there is more to see.
/// Put rows in a `RowGroup`.
class ListRow extends StatelessWidget {
  const ListRow({
    required this.title,
    this.onTap,
    this.fact,
    this.lines = const [],
    this.status,
    this.working = false,
    this.icon,
    super.key,
  }) : assert(lines.length <= 2, 'Show the rest on the detail screen.');

  final String title;

  /// Usually the quantity.
  final String? fact;

  final List<String> lines;
  final StatusChip? status;

  /// The AI is still writing this row, and [title] says so.
  final bool working;

  /// On the left, for a row that names a place or an action. Such a row has an
  /// arrow on the right if it opens something.
  final IconData? icon;

  /// Null when there is nothing to open.
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Material(
      color: colors.surface,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: Sizes.touch),
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: Space.screen,
              vertical: Space.md,
            ),
            child: _beside(
              colors,
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // The status moves below a title that needs the whole width.
                  if (working)
                    WorkingText(title)
                  else
                    Wrap(
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: Space.sm,
                      runSpacing: Space.xs,
                      children: [
                        Text(title, style: AppText.heading),
                        ?status,
                      ],
                    ),
                  if (fact case final fact?)
                    Padding(
                      padding: const EdgeInsets.only(top: Space.xs),
                      child: Text(fact, style: AppText.fact),
                    ),
                  for (final line in lines)
                    Padding(
                      padding: const EdgeInsets.only(top: Space.xs),
                      child: Text(
                        line,
                        style: AppText.small.copyWith(color: colors.textMuted),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// Puts the icon, if there is one, to the left of the text.
  Widget _beside(AppColors colors, Widget text) => icon == null
      ? text
      : Row(
          spacing: Space.lg,
          children: [
            Icon(icon, size: Sizes.icon, color: colors.textMuted),
            Expanded(child: text),
            if (onTap != null)
              Icon(
                Icons.chevron_right,
                size: Sizes.icon,
                color: colors.textMuted,
              ),
          ],
        );
}

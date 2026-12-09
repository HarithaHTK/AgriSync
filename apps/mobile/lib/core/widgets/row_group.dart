import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:material_ui/material_ui.dart';

/// Rows that belong together, in one rounded panel with dividers between them.
class RowGroup extends StatelessWidget {
  const RowGroup({required this.children, this.inset = true, super.key});

  final List<Widget> children;

  /// Keeps the panel off the edges of the screen. Turn it off where the
  /// content around it already does.
  final bool inset;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      for (final (index, child) in children.indexed)
        GroupedRow(
          first: index == 0,
          last: index == children.length - 1,
          inset: inset,
          child: child,
        ),
    ],
  );
}

/// One row's part of a [RowGroup], for long lists that build rows as they
/// scroll into view.
class GroupedRow extends StatelessWidget {
  const GroupedRow({
    required this.first,
    required this.last,
    required this.child,
    this.inset = true,
    super.key,
  });

  final bool first;
  final bool last;
  final bool inset;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final edge = BorderSide(color: colors.border);
    final corners = BorderRadius.vertical(
      top: first ? Corners.card.topLeft : Radius.zero,
      bottom: last ? Corners.card.bottomLeft : Radius.zero,
    );
    return Padding(
      padding: EdgeInsets.symmetric(horizontal: inset ? Space.screen : 0),
      child: DecoratedBox(
        position: DecorationPosition.foreground,
        decoration: BoxDecoration(
          borderRadius: corners,
          border: Border(
            left: edge,
            right: edge,
            top: first ? edge : BorderSide.none,
            bottom: last ? edge : BorderSide.none,
          ),
        ),
        child: ClipRRect(
          borderRadius: corners,
          child: ColoredBox(
            color: colors.surface,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                child,
                if (!last) const Divider(indent: Space.lg, endIndent: Space.lg),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

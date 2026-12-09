import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:material_ui/material_ui.dart';

/// The facts of a detail screen, kept together in one panel.
class FactPanel extends StatelessWidget {
  const FactPanel({required this.children, super.key});

  /// Usually `DetailRow`s.
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: Space.lg,
        vertical: Space.sm,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    ),
  );
}

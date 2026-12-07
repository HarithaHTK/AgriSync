import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/action_bar.dart';
import 'package:material_ui/material_ui.dart';

/// A detail or form screen: scrolling content with the main action fixed at
/// the bottom, above the keyboard.
class ActionScaffold extends StatelessWidget {
  const ActionScaffold({
    required this.title,
    required this.children,
    this.actions = const [],
    super.key,
  });

  final String title;
  final List<Widget> children;

  /// Buttons at the bottom, main action first.
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Column(
        children: [
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(Space.screen),
              children: children,
            ),
          ),
          if (actions.isNotEmpty) ActionBar(actions: actions),
        ],
      ),
    );
  }
}

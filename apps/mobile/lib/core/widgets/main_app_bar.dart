import 'package:agrisync/core/theme/app_motion.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:material_ui/material_ui.dart';

/// The bar of a screen that can be a tab. As a tab its title is large, and
/// shrinks once the list below is scrolled. Opened from another screen, it has
/// a back button and the usual title.
class MainAppBar extends StatefulWidget implements PreferredSizeWidget {
  const MainAppBar({
    required this.title,
    this.actions = const [],
    this.bottom,
    super.key,
  });

  final String title;
  final List<Widget> actions;

  /// Tabs under the title.
  final PreferredSizeWidget? bottom;

  @override
  Size get preferredSize =>
      Size.fromHeight(kToolbarHeight + (bottom?.preferredSize.height ?? 0));

  @override
  State<MainAppBar> createState() => _MainAppBarState();
}

class _MainAppBarState extends State<MainAppBar> {
  ScrollNotificationObserverState? _observer;
  bool _scrolled = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _observer?.removeListener(_onScroll);
    _observer = ScrollNotificationObserver.maybeOf(context)
      ?..addListener(_onScroll);
  }

  @override
  void dispose() {
    _observer?.removeListener(_onScroll);
    super.dispose();
  }

  void _onScroll(ScrollNotification notification) {
    // Not the sideways movement between tabs.
    if (notification is! ScrollUpdateNotification ||
        notification.metrics.axis != Axis.vertical) {
      return;
    }
    final scrolled = notification.metrics.extentBefore > 0;
    if (scrolled != _scrolled) setState(() => _scrolled = scrolled);
  }

  @override
  Widget build(BuildContext context) {
    final large = !_scrolled && !(ModalRoute.canPopOf(context) ?? false);
    final color = AppBarTheme.of(context).foregroundColor;
    return AppBar(
      title: AnimatedDefaultTextStyle(
        duration: MediaQuery.disableAnimationsOf(context)
            ? Duration.zero
            : Motion.short,
        curve: Motion.curve,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: (large ? AppText.largeTitle : AppText.title).copyWith(
          color: color,
        ),
        child: Text(widget.title),
      ),
      actions: widget.actions,
      bottom: widget.bottom,
    );
  }
}

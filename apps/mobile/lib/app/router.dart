import 'package:agrisync/app/start_screen.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/dev/gallery.dart';
import 'package:agrisync/features/auth/presentation/login_screen.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

const _login = '/login';

final routerProvider = Provider<GoRouter>((ref) {
  // Tells the router to run its redirect again when someone signs in or out.
  final changed = ValueNotifier(0);
  ref.listen(sessionProvider, (_, _) => changed.value++);

  final router = GoRouter(
    refreshListenable: changed,
    redirect: (context, state) {
      final where = state.matchedLocation;
      // The widget gallery is for developers and needs no sign-in.
      if (kDebugMode && where.startsWith('/gallery')) return null;
      final session = ref.read(sessionProvider);
      // Still checking the saved sign-in, or unable to: wait on the start
      // screen, which shows a spinner or a retry.
      if (session.isLoading || session.hasError) {
        return where == '/' ? null : '/';
      }
      if (session.value == null) {
        final public =
            where == _login || kDebugMode && where.startsWith('/gallery');
        return public ? null : _login;
      }
      return where == _login ? '/' : null;
    },
    routes: [
      GoRoute(path: '/', builder: (context, state) => const StartScreen()),
      GoRoute(path: _login, builder: (context, state) => const LoginScreen()),
      if (kDebugMode) galleryRoute,
    ],
  );
  ref.onDispose(router.dispose);
  ref.onDispose(changed.dispose);
  return router;
});

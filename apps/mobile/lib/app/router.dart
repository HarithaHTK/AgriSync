import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/app/start_screen.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/dev/gallery.dart';
import 'package:agrisync/features/auth/presentation/login_screen.dart';
import 'package:agrisync/features/auth/presentation/register_screen.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

const _login = '/login';
const _register = '/login/register';
const _splash = '/splash';

final routerProvider = Provider<GoRouter>((ref) {
  // Tells the router to run its redirect again when someone signs in or out,
  // or the splash is over.
  final changed = ValueNotifier(0);
  ref.listen(sessionProvider, (_, _) => changed.value++);
  ref.listen(splashSeenProvider, (_, _) => changed.value++);

  final router = GoRouter(
    initialLocation: _splash,
    refreshListenable: changed,
    redirect: (context, state) {
      final where = state.matchedLocation;
      // The widget gallery is for developers and needs no sign-in.
      if (kDebugMode && where.startsWith('/gallery')) return null;
      final session = ref.read(sessionProvider);
      // The splash stays until it has been seen and the first check of the
      // saved sign-in is over.
      final firstCheck =
          session.isLoading && !session.hasValue && !session.hasError;
      if (!ref.read(splashSeenProvider) || firstCheck) {
        return where == _splash ? null : _splash;
      }
      // The saved sign-in couldn't be checked: the start screen has a retry.
      if (session.hasError) return where == '/' ? null : '/';
      final signedOutScreen = where == _login || where == _register;
      if (session.value == null) return signedOutScreen ? null : _login;
      return signedOutScreen || where == _splash ? '/' : null;
    },
    routes: [
      GoRoute(path: _splash, builder: (context, state) => const SplashScreen()),
      GoRoute(path: '/', builder: (context, state) => const StartScreen()),
      GoRoute(
        path: _login,
        builder: (context, state) => const LoginScreen(),
        routes: [
          // Under sign-in, so the phone's back button returns there.
          GoRoute(
            path: 'register',
            builder: (context, state) => const RegisterScreen(),
          ),
        ],
      ),
      if (kDebugMode) galleryRoute,
    ],
  );
  ref.onDispose(router.dispose);
  ref.onDispose(changed.dispose);
  return router;
});

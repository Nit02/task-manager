"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import { Loader2, Mail, Lock, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";

interface ErrorResponse {
  message: string;
}

export default function Login() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    setLoading(true);

    try {
      const res = await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/auth/login`,
        {
          email,
          password,
        },
        {
          withCredentials: true,
        }
      );

      localStorage.setItem("accessToken", res.data.accessToken);

      toast.success("Login successful 🎉");

      router.push("/dashboard");
    } catch (error: unknown) {
      if (axios.isAxiosError<ErrorResponse>(error)) {
        toast.error(error.response?.data.message ?? "Login failed");
      } else {
        toast.error("Unexpected error occurred");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center 
      bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 px-4"
    >
      <Card
        className="w-full max-w-md rounded-3xl shadow-xl border-0 
        bg-white/80 backdrop-blur-md"
      >
        <CardContent className="p-10">
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <div
                className="p-3 rounded-2xl bg-gradient-to-tr 
                from-indigo-500 to-purple-500 text-white shadow-md"
              >
                <LogIn className="h-6 w-6" />
              </div>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-gray-800">
              Task Manager
            </h1>

            <p className="text-sm text-gray-500 mt-2">
              Welcome back 👋
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            {/* Email */}
            <div className="space-y-2">
              <Label>Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-indigo-400" />
                <Input
                  type="email"
                  placeholder="you@example.com"
                  className="pl-10 h-11 rounded-xl text-black"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Password */}
            <div className="space-y-2">
              <Label>Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-indigo-400" />
                <Input
                  type="password"
                  placeholder="••••••••"
                  className="pl-10 h-11 rounded-xl text-black"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl text-base font-medium 
                bg-gradient-to-r from-indigo-500 to-purple-500 
                hover:from-indigo-600 hover:to-purple-600 
                text-white shadow-md transition-all duration-300"
            >
              {loading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Login
            </Button>
          </form>

          <p className="text-sm text-center mt-6 text-gray-500">
            Don’t have an account?{" "}
            <span
              className="text-indigo-600 font-medium cursor-pointer hover:underline"
              onClick={() => router.push("/register")}
            >
              Register
            </span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
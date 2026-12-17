import React, { useMemo, useState, useEffect } from "react";
import {
  Box,
  Button,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  Icon,
  Input,
  InputGroup,
  InputRightElement,
  Text,
} from "@chakra-ui/react";
import { useHistory } from "react-router-dom";
import { MdEmail, MdLock, MdOutlineRemoveRedEye } from "react-icons/md";
import { RiEyeCloseLine } from "react-icons/ri";
import { useDispatch } from "react-redux";
import { isStagingEnvironment, STAGING_BANNER_HEIGHT } from "components/StagingBanner";
import loginBackground from "assets/img/christmas/dark-bg.jpg";
import ChristmasToggle from "components/seasonal/ChristmasToggle";
import SantaHat from "components/seasonal/SantaHat";
import SnowFall from "components/seasonal/SnowFall";
import LoginGreeting from "components/seasonal/LoginGreeting";
import useChristmasTheme from "hooks/useChristmasTheme";
import { loginSuccess } from "redux/slices/userSlice";
import api from "api/axios";
import { getApiEndpoint } from "config/api";
import { AUTH_CONTEXTS, getStoredAuth } from "utils/authStorage";
import { getHomePathForUserType, isClientUserType, resolveStoredUserType } from "utils/userType";

function ClientLogin() {
  const history = useHistory();
  const dispatch = useDispatch();
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // The login screen fits the window by itself, so the page must not show its own scrollbar
  useEffect(() => {
    const previousHtml = document.documentElement.style.overflow;
    const previousBody = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previousHtml;
      document.body.style.overflow = previousBody;
    };
  }, []);
  const [errorMessage, setErrorMessage] = useState("");
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  // Christmas theme ON: night scene with a transparent glass card and light text.
  // OFF: the original light login.
  const { enabled: themed } = useChristmasTheme();
  const night = themed;
  const muted = night ? "whiteAlpha.800" : "secondaryGray.700";
  const headingColor = night ? "white" : "navy.700";
  const iconColor = night ? "whiteAlpha.800" : "secondaryGray.600";
  let inputProps = {};
  if (night) {
    inputProps = {
      bg: "rgba(255, 255, 255, 0.12)",
      borderColor: "whiteAlpha.400",
      color: "white",
      _placeholder: { color: "whiteAlpha.700" },
      _hover: { borderColor: "whiteAlpha.600" },
      _focus: { borderColor: "white", boxShadow: "0 0 0 1px rgba(255, 255, 255, 0.8)" },
    };
  }

  const initials = useMemo(() => {
    if (!formData.email) return "C";
    return formData.email.trim().charAt(0).toUpperCase();
  }, [formData.email]);

  useEffect(() => {
    const clientAuth = getStoredAuth(AUTH_CONTEXTS.CLIENT);
    if (clientAuth.token && isClientUserType(clientAuth.user?.user_type)) {
      history.replace(getHomePathForUserType(clientAuth.user.user_type));
    }
  }, [history]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errorMessage) setErrorMessage("");
  };

  const loginWithApi = async (email, password) => {
    const payload = { login: email, password };
    const response = await api.post(getApiEndpoint("LOGIN"), payload);
    const result = response?.data?.result;

    if (!result) {
      throw new Error("Invalid response from server");
    }

    if (result.status === "error") {
      throw new Error(result.message || "Login failed");
    }

    if (result.status === "success") {
      return {
        user: {
          id: result.user_id || Date.now(),
          email,
          name: result.name || email.split("@")[0],
          role: result.role || "user",
          user_type: resolveStoredUserType(result.user_type, "client"),
        },
        token: result.session_id || result.token || "client_session_token",
      };
    }

    throw new Error("Unable to log in");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!formData.email || !formData.password) {
      setErrorMessage("Email and password are required.");
      return;
    }

    try {
      setIsSubmitting(true);
      const authData = await loginWithApi(formData.email, formData.password);
      dispatch(loginSuccess(authData));
      history.push(getHomePathForUserType(authData.user.user_type));
    } catch (error) {
      setErrorMessage(error.message || "Login failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Flex
      minH={isStagingEnvironment ? `calc(100vh - ${STAGING_BANNER_HEIGHT})` : "100vh"}
      align="center"
      justify="center"
      bg={night ? "#0b1630" : "secondaryGray.300"}
      bgImage={
        night
          ? `linear-gradient(rgba(6, 12, 30, 0.35), rgba(6, 12, 30, 0.35)), url(${loginBackground})`
          : undefined
      }
      bgSize="cover"
      bgPosition="center"
      bgRepeat="no-repeat"
      px={{ base: 4, md: 8 }}
      py={{ base: 6, md: 12 }}
      position="relative"
      overflow="hidden"
    >
      {themed ? <SnowFall /> : null}
      <ChristmasToggle />
      <Box
        w="100%"
        maxW="460px"
        bg={night ? "rgba(10, 18, 40, 0.38)" : "white"}
        sx={themed ? { backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)" } : undefined}
        borderRadius="2xl"
        border="1px solid"
        borderColor={night ? "whiteAlpha.300" : "secondaryGray.200"}
        boxShadow={
          night
            ? "0 20px 60px rgba(0, 0, 0, 0.45)"
            : "0 20px 60px rgba(23, 70, 147, 0.14)"
        }
        p={{ base: 6, md: 10 }}
        position="relative"
        zIndex={1}
      >
        {themed ? (
          <SantaHat
            position="absolute"
            top={{ base: "-46px", md: "-70px" }}
            left={{ base: "-10px", md: "-52px" }}
            w={{ base: "104px", md: "170px" }}
            transform="rotate(4deg)"
            zIndex={2}
          />
        ) : null}
        <Flex align="center" justify="space-between" mb={7}>
          <Box>
            <Text fontSize="sm" color={muted} fontWeight="600">
              Client Access Portal
            </Text>
            <Heading mt={1} color={headingColor} fontSize={{ base: "26px", md: "32px" }} lineHeight={{ base: "34px", md: "40px" }}>
              Welcome back
            </Heading>
          </Box>
          <Flex
            align="center"
            justify="center"
            w="46px"
            h="46px"
            borderRadius="full"
            bg={night ? "whiteAlpha.300" : "secondaryGray.300"}
            color={night ? "white" : "#174693"}
            fontWeight="700"
            fontSize="md"
          >
            {initials}
          </Flex>
        </Flex>

        <Text mb={6} color={muted} fontSize="sm">
          Sign in to access your vessel details and client resources.
        </Text>

        <form onSubmit={handleSubmit}>
          <FormControl mb={4} isRequired>
            <FormLabel fontSize="sm" fontWeight="500" color={headingColor}>
              Email
            </FormLabel>
            <InputGroup>
              <Input
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="name@company.com"
                h="48px"
                borderRadius="12px"
                fontSize="sm"
                fontWeight="500"
                {...inputProps}
              />
              <InputRightElement h="48px">
                <Icon as={MdEmail} color={iconColor} />
              </InputRightElement>
            </InputGroup>
          </FormControl>

          <FormControl mb={2} isRequired>
            <FormLabel fontSize="sm" fontWeight="500" color={headingColor}>
              Password
            </FormLabel>
            <InputGroup>
              <Input
                name="password"
                type={showPassword ? "text" : "password"}
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter your password"
                h="48px"
                borderRadius="12px"
                pr="44px"
                fontSize="sm"
                fontWeight="500"
                {...inputProps}
              />
              <InputRightElement h="48px" pr="1">
                <Icon
                  as={showPassword ? RiEyeCloseLine : MdOutlineRemoveRedEye}
                  color={iconColor}
                  cursor="pointer"
                  onClick={() => setShowPassword((prev) => !prev)}
                />
              </InputRightElement>
            </InputGroup>
          </FormControl>

          {errorMessage ? (
            <Text mt={3} mb={2} color="red.500" fontSize="sm" fontWeight="500">
              {errorMessage}
            </Text>
          ) : null}

          <Button
            mt={5}
            w="100%"
            h="50px"
            type="submit"
            borderRadius="12px"
            variant="brand"
            leftIcon={<Icon as={MdLock} />}
            isLoading={isSubmitting}
            loadingText="Signing In"
            fontSize="sm"
            fontWeight="500"
          >
            Login to Client Portal
          </Button>
        </form>
        {themed ? <LoginGreeting mt={6} /> : null}
      </Box>
    </Flex>
  );
}

export default ClientLogin;

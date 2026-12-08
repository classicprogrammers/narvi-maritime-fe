import React from "react";
import { NavLink, useHistory } from "react-router-dom";
// Chakra imports
import {
  Box,
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  Icon,
  Input,
  InputGroup,
  InputRightElement,
  Text,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
// Custom components
import DefaultAuth from "layouts/auth/Default";
import { FailureModal } from "components/modals";
// Assets
import illustration from "assets/img/auth/auth.png";
import { MdEmail, MdLock, MdOutlineRemoveRedEye } from "react-icons/md";
import { RiEyeCloseLine } from "react-icons/ri";
// Redux
import { useUser } from "redux/hooks/useUser";
import { useDispatch } from "react-redux";
import { loginSuccess } from "../../../redux/slices/userSlice";
// API
import { getApiEndpoint } from "../../../config/api";
import api from "../../../api/axios";
import { consumeSessionExpired } from "../../../utils/sessionExpiredNotice";
import { isStagingEnvironment, STAGING_BANNER_HEIGHT } from "components/StagingBanner";
import loginBackground from "assets/img/christmas/dark-bg.jpg";
import ChristmasToggle from "components/seasonal/ChristmasToggle";
import SantaHat from "components/seasonal/SantaHat";
import SnowFall from "components/seasonal/SnowFall";
import LoginGreeting from "components/seasonal/LoginGreeting";
import useChristmasTheme from "hooks/useChristmasTheme";
import { getHomePathForUserType, isClientUserType, resolveStoredUserType } from "../../../utils/userType";

function SignIn() {
  const history = useHistory();

  // Redux user state and actions
  const { error, clearError } = useUser();
  const dispatch = useDispatch();
  const toast = useToast();

  // Modal states
  const [isFailureModalOpen, setIsFailureModalOpen] = React.useState(false);
  const [modalMessage, setModalMessage] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Christmas theme ON: night scene, glass card, light text. OFF: the original sign-in.
  const { enabled: themed } = useChristmasTheme();
  const themedInputProps = themed
    ? {
        bg: "rgba(255, 255, 255, 0.12)",
        borderColor: "whiteAlpha.400",
        color: "white",
        _placeholder: { color: "whiteAlpha.700" },
        _hover: { borderColor: "whiteAlpha.600" },
        _focus: { borderColor: "white", boxShadow: "0 0 0 1px rgba(255, 255, 255, 0.8)" },
      }
    : {};
  const cardBg = useColorModeValue("white", "navy.800");

  // Chakra color mode
  const baseTextColor = useColorModeValue("navy.700", "white");
  const textColor = themed ? "white" : baseTextColor;
  const muted = themed ? "whiteAlpha.800" : "secondaryGray.700";
  const iconColor = themed ? "whiteAlpha.800" : "secondaryGray.600";

  // Form state
  const [show, setShow] = React.useState(false);
  const [formData, setFormData] = React.useState({
    email: "",
    password: "",
    rememberMe: false,
  });

  const handleClick = () => setShow(!show);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // Login API call function
  const handleLoginApi = async (email, password) => {
    try {
      const payload = {
        login: email,
        password: password,
      };

      const response = await api.post(getApiEndpoint("LOGIN"), payload);

      const result = response.data;

      // Check if authentication was successful based on backend response format
      if (result.result && result.result.status === "success") {
        return {
          success: true,
          user: {
            id: result.result.user_id || Date.now(),
            email: email,
            name: result.result.name || email,
            role: result.result.role || "user",
            user_type: resolveStoredUserType(result.result.user_type, "user"),
            avatar: null,
            permissions: ["read"],
            createdAt: new Date().toISOString(),
          },
          token: result.result.session_id || result.result.token || "session_token",
        };
      } else if (result.result && result.result.status === "error") {
        throw new Error(result.result.message || "Login failed");
      } else {
        throw new Error("Invalid response from server");
      }
    } catch (error) {
      console.error("🔐 Login API failed:", error);

      // If it's a network error, log it
      if (error.name === "TypeError" && error.message.includes("Failed to fetch")) {
        console.log("🔐 Network error - backend server may be down");
      }

      throw error;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.email || !formData.password) {
      setModalMessage("Please fill in all required fields");
      setIsFailureModalOpen(true);
      return;
    }

    let succeeded = false;
    try {
      setIsSubmitting(true);
      const apiResult = await handleLoginApi(formData.email, formData.password);

      if (apiResult.success) {
        dispatch(loginSuccess({
          user: apiResult.user,
          token: apiResult.token,
        }));

        // Master data is preloaded by admin layout when user lands on dashboard (avoids duplicate API calls)

        const homePath = getHomePathForUserType(apiResult.user.user_type);
        toast({
          title: "Login successful",
          description: isClientUserType(apiResult.user.user_type)
            ? "Redirecting to the client portal..."
            : "Redirecting to the dashboard...",
          status: "success",
          position: "top",
          duration: 3000,
          isClosable: true,
        });
        succeeded = true;

        history.push(homePath);
        return;
      } else {
        setModalMessage("Login failed. Please check your credentials.");
        setIsFailureModalOpen(true);
      }
    } catch (error) {
      console.error('🔐 Login error:', error);
      setModalMessage(error.message || "Login failed. Please try again.");
      setIsFailureModalOpen(true);
    } finally {
      if (!succeeded) setIsSubmitting(false);
    }
  };

  // Tell the user once if they were sent here by an expired session
  React.useEffect(() => {
    const expiredMessage = consumeSessionExpired();
    if (expiredMessage) {
      toast({
        id: "session-expired",
        title: expiredMessage,
        status: "warning",
        duration: 8000,
        isClosable: true,
      });
    }
  }, [toast]);

  // The card scrolls inside its own fixed container, so the page itself must not
  // also scroll (the layout's 97vh height plus the staging banner padding overflows).
  React.useEffect(() => {
    const previousHtml = document.documentElement.style.overflow;
    const previousBody = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previousHtml;
      document.body.style.overflow = previousBody;
    };
  }, []);

  // Clear error when component unmounts or error changes
  React.useEffect(() => {
    if (error) {
      setModalMessage(error);
      setIsFailureModalOpen(true);
      clearError();
    }
  }, [error, clearError]);

  // Error boundary for debugging
  React.useEffect(() => {
    const handleError = (error) => {
      console.error('Global error caught:', error);
    };

    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);

  return (
    <DefaultAuth illustrationBackground={illustration} image={illustration}>
      {themed ? (
        <Box
          aria-hidden="true"
          position="fixed"
          top={isStagingEnvironment ? STAGING_BANNER_HEIGHT : 0}
          right={0}
          bottom={0}
          left={0}
          bg="#0b1630"
          bgImage={`linear-gradient(rgba(6, 12, 30, 0.35), rgba(6, 12, 30, 0.35)), url(${loginBackground})`}
          bgSize="cover"
          bgPosition="center"
          bgRepeat="no-repeat"
          pointerEvents="none"
          zIndex={0}
        />
      ) : null}
      {themed ? <SnowFall /> : null}
      <ChristmasToggle />
      <Flex
        position="fixed"
        top={isStagingEnvironment ? STAGING_BANNER_HEIGHT : 0}
        right={0}
        bottom={0}
        left={0}
        align="center"
        justify="center"
        overflowY="auto"
        px={{ base: 4, md: 8 }}
        py={{ base: 6, md: 12 }}
        zIndex={1}
      >
        <Box
          w="100%"
          maxW="460px"
          m="auto"
          bg={themed ? "rgba(10, 18, 40, 0.38)" : cardBg}
          sx={themed ? { backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)" } : undefined}
          borderRadius="2xl"
          border="1px solid"
          borderColor={themed ? "whiteAlpha.300" : "secondaryGray.200"}
          boxShadow={themed ? "0 20px 60px rgba(0, 0, 0, 0.45)" : "0 20px 60px rgba(23, 70, 147, 0.14)"}
          p={{ base: 6, md: 10 }}
          position="relative"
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
          <Box textAlign="center" mb={7}>
            <Text fontSize="sm" color={muted} fontWeight="600">
              Admin Access Portal
            </Text>
            <Heading mt={1} color={textColor} fontSize={{ base: "26px", md: "32px" }} lineHeight={{ base: "34px", md: "40px" }}>
              Welcome back
            </Heading>
            <Text mt={3} color={muted} fontSize="sm">
              Your fleet, stock and shipments, all in one place.
            </Text>
          </Box>

          <form onSubmit={handleSubmit}>
            <FormControl mb={4} isRequired>
              <FormLabel fontSize="sm" fontWeight="500" color={textColor}>
                Email
              </FormLabel>
              <InputGroup>
                <Input
                  name="email"
                  type="text"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="name@company.com"
                  h="48px"
                  borderRadius="12px"
                  fontSize="sm"
                  fontWeight="500"
                  {...themedInputProps}
                />
                <InputRightElement h="48px">
                  <Icon as={MdEmail} color={iconColor} />
                </InputRightElement>
              </InputGroup>
            </FormControl>

            <FormControl mb={2} isRequired>
              <FormLabel fontSize="sm" fontWeight="500" color={textColor}>
                Password
              </FormLabel>
              <InputGroup>
                <Input
                  name="password"
                  type={show ? "text" : "password"}
                  value={formData.password}
                  onChange={handleInputChange}
                  placeholder="Enter your password"
                  h="48px"
                  borderRadius="12px"
                  pr="44px"
                  fontSize="sm"
                  fontWeight="500"
                  {...themedInputProps}
                />
                <InputRightElement h="48px" pr="1">
                  <Icon
                    as={show ? RiEyeCloseLine : MdOutlineRemoveRedEye}
                    color={iconColor}
                    cursor="pointer"
                    onClick={handleClick}
                  />
                </InputRightElement>
              </InputGroup>
            </FormControl>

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
              Login
            </Button>
          </form>
          {themed ? <LoginGreeting mt={6} /> : null}
        </Box>
      </Flex>

      {/* Failure Modal */}
      <FailureModal
        isOpen={isFailureModalOpen}
        onClose={() => setIsFailureModalOpen(false)}
        title="Login Failed"
        message={modalMessage}
      />
    </DefaultAuth>
  );
}

export default SignIn;
